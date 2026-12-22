package api

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/coder/websocket"
	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// AppSettings are application-wide settings.
type AppSettings struct {
	IdleShutdownMinutes int    `json:"idleShutdownMinutes" validate:"min=0,max=1440"`
	DefaultEditor       string `json:"defaultEditor" validate:"oneof=vscode cursor zed"`
	DemoControls        bool   `json:"demoControls"`
	// MockSpeed paces the simulated provider: slow, normal or fast.
	MockSpeed   string `json:"mockSpeed" validate:"omitempty,oneof=slow normal fast"`
	SessionMode string `json:"sessionMode" validate:"omitempty,oneof=persistent resume"`
}

// Settings loads the application settings (defaults come from config).
func (s *Server) Settings(ctx context.Context) AppSettings {
	out := AppSettings{IdleShutdownMinutes: s.Config.IdleShutdownMinutes, DefaultEditor: "vscode", DemoControls: s.Config.Dev, MockSpeed: "normal", SessionMode: "persistent"}
	if row, err := s.DB.R.GetSetting(ctx, "app"); err == nil {
		_ = json.Unmarshal(row.Value, &out)
	}
	return out
}

func (s *Server) mountGlobal(r chi.Router) {
	s.mountGlobalAuth(r)
	r.Get("/cluster-providers", s.get(func(c *Ctx) (any, error) {
		return map[string]any{"providers": s.Clusters.DetectAll(c.R.Context())}, nil
	}))
	r.Get("/workspaces", s.get(func(c *Ctx) (any, error) {
		rows, err := s.DB.R.ListWorkspacesForUser(c.R.Context(), c.P.User.ID)
		if err != nil {
			return nil, err
		}
		if rows == nil {
			rows = []store.Workspace{}
		}
		return map[string]any{"workspaces": rows}, nil
	}))
	r.Get("/storage/providers", s.get(func(c *Ctx) (any, error) {
		reports, err := s.Storage.InspectAll(c.R.Context())
		return map[string]any{"providers": reports}, err
	}))
	r.Post("/storage/providers/{pid}/scan", s.act(func(c *Ctx) (any, error) {
		report, err := s.Storage.Inspect(c.R.Context(), c.Param("pid"))
		return map[string]any{"provider": report}, err
	}))
	r.Post("/storage/providers/{pid}/clear-cache", s.act(func(c *Ctx) (any, error) {
		result, err := s.Storage.ClearCache(c.R.Context(), c.Param("pid"))
		return result, err
	}))
	r.Post("/storage/providers/{pid}/open", s.act(func(c *Ctx) (any, error) {
		if err := s.Storage.Open(c.R.Context(), c.Param("pid")); err != nil {
			return nil, err
		}
		return map[string]any{"ok": true}, nil
	}))
	r.Post("/workspaces", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Name        string `json:"name" validate:"required,min=1,max=100"`
			Description string `json:"description" validate:"max=500"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		if c.P.User.ID == "" {
			return nil, apperr.Forbidden("Create an account first.")
		}
		ws, err := s.createWorkspace(c.R.Context(), c.P.User.ID, b.Name, b.Description, false)
		if err != nil {
			return nil, err
		}
		return created{map[string]any{"workspace": ws}}, nil
	}))
	r.Get("/settings", s.get(func(c *Ctx) (any, error) { return s.Settings(c.R.Context()), nil }))
	r.Put("/settings", s.act(func(c *Ctx) (any, error) {
		in := s.Settings(c.R.Context())
		if err := c.Bind(&in); err != nil {
			return nil, err
		}
		if err := s.DB.W.UpsertSetting(c.R.Context(), store.UpsertSettingParams{Key: "app", Value: jsonx.Of(in)}); err != nil {
			return nil, err
		}
		return in, nil
	}))
	r.Get("/system", s.get(func(c *Ctx) (any, error) {
		v, _ := s.DB.Version(c.R.Context())
		return map[string]any{
			"version": Version, "pid": os.Getpid(), "addr": s.Config.Addr, "startedAt": s.Started.UTC().Format(time.RFC3339),
			"uptimeSeconds": int(time.Since(s.Started).Seconds()), "schemaVersion": v, "connectedClients": s.Bus.Hub.Count(),
			"activeExecutions": s.Runner.ActiveCount(), "idleShutdownMinutes": s.Settings(c.R.Context()).IdleShutdownMinutes,
			"metrics": executor.CurrentMetrics(), "processes": s.Processes.List(),
		}, nil
	}))
	r.Post("/system/processes/{id}/terminate", s.act(func(c *Ctx) (any, error) {
		if err := s.Processes.Terminate(c.R.Context(), c.Param("id")); err != nil {
			return nil, apperr.NotFound("Managed process")
		}
		return map[string]any{"ok": true}, nil
	}))
	r.Post("/system/shutdown", s.act(func(c *Ctx) (any, error) {
		if c.P.Via != "cli" {
			return nil, apperr.Forbidden("Only the local CLI may stop the service.")
		}
		go func() { time.Sleep(100 * time.Millisecond); s.Shutdown() }()
		return map[string]any{"ok": true}, nil
	}))
	s.mountFS(r)
	r.Get("/ws", s.ws)
	r.Post("/demo/seed", s.act(s.demoSeed))
	r.Post("/demo/reset", s.act(s.demoReset))
}

func (s *Server) demoSeed(c *Ctx) (any, error) {
	res, err := s.Demo.Seed(c.R.Context(), c.P.User.ID)
	if err != nil {
		return nil, err
	}
	// Seeding turns the demo controls on so the scenarios are reachable.
	cur := s.Settings(c.R.Context())
	cur.DemoControls = true
	_ = s.DB.W.UpsertSetting(c.R.Context(), store.UpsertSettingParams{Key: "app", Value: jsonx.Of(cur)})
	return res, nil
}

func (s *Server) demoReset(c *Ctx) (any, error) {
	n, err := s.Demo.Reset(c.R.Context())
	if err != nil {
		return nil, err
	}
	return map[string]any{"removedWorkspaces": n}, nil
}

// ws upgrades to a WebSocket and streams events for one workspace.
//
// Protocol (JSON text frames). Server -> client: hello{lastSeq}, event{event}, resync, ping.
// Client -> server: watch{conversationId}, unwatch{conversationId}, pong.
// Durable events carry a monotonically increasing seq; ephemeral ones (stream deltas, progress) have seq 0.
func (s *Server) ws(w http.ResponseWriter, r *http.Request) {
	p := principalOf(r)
	wid := r.URL.Query().Get("workspaceId")
	if _, err := s.DB.R.GetMembership(r.Context(), store.GetMembershipParams{WorkspaceID: wid, UserID: p.User.ID}); err != nil || p.User.ID == "" {
		writeError(w, r, apperr.NotFound("Workspace"))
		return
	}
	if !s.originAllowed(r) {
		writeError(w, r, apperr.Forbidden("Cross-origin WebSocket blocked."))
		return
	}
	since, _ := strconv.ParseInt(r.URL.Query().Get("since"), 10, 64)
	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{InsecureSkipVerify: true}) // origin checked above
	if err != nil {
		return
	}
	defer conn.CloseNow()
	conn.SetReadLimit(64 << 10)
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()

	sub := s.Bus.Hub.Subscribe(wid)
	defer s.Bus.Hub.Unsubscribe(sub)

	send := func(v any) error {
		b, _ := json.Marshal(v)
		wctx, c := context.WithTimeout(ctx, 10*time.Second)
		defer c()
		return conn.Write(wctx, websocket.MessageText, b)
	}
	maxSeq, _ := s.DB.R.MaxEventSeq(ctx, wid)
	if err := send(map[string]any{"type": "hello", "lastSeq": maxSeq, "serverTime": time.Now().UTC().Format(time.RFC3339)}); err != nil {
		return
	}
	lastSent := since
	if since > 0 {
		const batch = 1000
		rows, err := s.DB.R.ListEventsSince(ctx, store.ListEventsSinceParams{WorkspaceID: wid, Seq: since, Limit: batch})
		if err != nil {
			return
		}
		if len(rows) == batch {
			if send(map[string]any{"type": "resync"}) != nil {
				return
			}
			lastSent = maxSeq
		} else {
			for _, row := range rows {
				if send(map[string]any{"type": "event", "event": events.FromRow(row)}) != nil {
					return
				}
				lastSent = row.Seq
			}
		}
	} else {
		lastSent = maxSeq
	}

	lastRead := make(chan struct{}, 1)
	go func() { // reader: watch/unwatch/pong
		defer cancel()
		for {
			rctx, c := context.WithTimeout(ctx, 60*time.Second)
			_, data, err := conn.Read(rctx)
			c()
			if err != nil {
				return
			}
			var m struct {
				Type           string `json:"type"`
				ConversationID string `json:"conversationId"`
			}
			if json.Unmarshal(data, &m) != nil {
				continue
			}
			switch m.Type {
			case "watch":
				if cv, err := s.DB.R.GetConversation(ctx, store.GetConversationParams{WorkspaceID: wid, ID: m.ConversationID}); err == nil {
					sub.Watch(cv.ID, true)
				}
			case "unwatch":
				sub.Watch(m.ConversationID, false)
			}
			select {
			case lastRead <- struct{}{}:
			default:
			}
		}
	}()

	tick := time.NewTicker(20 * time.Second)
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			conn.Close(websocket.StatusNormalClosure, "bye")
			return
		case <-s.closing:
			conn.Close(websocket.StatusGoingAway, "server shutting down")
			return
		case <-sub.Lagged:
			conn.Close(websocket.StatusTryAgainLater, "client too slow; reconnect")
			return
		case <-tick.C:
			if send(map[string]any{"type": "ping", "t": time.Now().UnixMilli()}) != nil {
				return
			}
		case ev := <-sub.C:
			if !ev.Ephemeral {
				if ev.Seq <= lastSent {
					continue
				}
				lastSent = ev.Seq
			}
			if send(map[string]any{"type": "event", "event": ev}) != nil {
				return
			}
		}
	}
}

// providerView is the catalog entry plus this workspace's configuration and local availability.
type providerView struct {
	executor.Provider
	Installed bool   `json:"installed"`
	Available bool   `json:"available"`
	Reason    string `json:"reason"`
	Config    struct {
		Enabled          bool     `json:"enabled"`
		DefaultModel     string   `json:"defaultModel"`
		DefaultEffort    string   `json:"defaultEffort"`
		ExecutablePath   string   `json:"executablePath"`
		CompactThreshold *float64 `json:"compactThreshold,omitempty"`
	} `json:"config"`
}

func (s *Server) providers(ctx context.Context, wid string) ([]providerView, error) {
	rows, err := s.DB.R.ListProviderConfigs(ctx, wid)
	if err != nil {
		return nil, err
	}
	cfgs := map[string]store.ProviderConfig{}
	for _, row := range rows {
		cfgs[row.ProviderID] = row
	}
	var out []providerView
	for _, p := range executor.Catalog() {
		v := providerView{Provider: p, Installed: p.Installed()}
		v.Config.Enabled = true
		if c, ok := cfgs[p.ID]; ok {
			v.Config.Enabled, v.Config.DefaultModel, v.Config.DefaultEffort, v.Config.ExecutablePath = c.Enabled, c.DefaultModel, c.DefaultEffort, c.ExecutablePath
			v.Config.CompactThreshold = c.CompactThreshold
		}
		switch {
		case !p.Implemented:
			v.Reason = "The " + p.Name + " executor adapter is not implemented yet."
		case !v.Installed:
			v.Reason = p.Binary + " was not found on PATH."
		case !v.Config.Enabled:
			v.Reason = "Disabled for this workspace."
		}
		v.Available = p.Implemented && v.Installed && v.Config.Enabled
		out = append(out, v)
	}
	return out, nil
}
