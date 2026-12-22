// Package api is the HTTP + WebSocket surface. Handlers are thin: validation, authorization and
// mapping to the store, the orchestrator and the event bus.
package api

import (
	"context"
	"encoding/json"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/psylog/relay/internal/agent"
	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/auth"
	"github.com/psylog/relay/internal/clusters"
	"github.com/psylog/relay/internal/config"
	"github.com/psylog/relay/internal/db"
	"github.com/psylog/relay/internal/demo"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/labterminal"
	"github.com/psylog/relay/internal/orchestrator"
	"github.com/psylog/relay/internal/storage"
	"github.com/psylog/relay/internal/store"
)

// Version is stamped at build time.
var Version = "dev"

// Deps are the server's collaborators.
type Deps struct {
	Config    config.Config
	DB        *db.DB
	Bus       *events.Bus
	Auth      *auth.Service
	Runner    *orchestrator.Runner
	Agent     *agent.Service // set by New
	Processes *executor.ProcessRegistry
	Demo      *demo.Seeder
	Storage   storage.Manager
	Clusters  *clusters.Registry
	Kind      clusters.KindOperations
	Terminal  labterminal.Starter
	Log       *slog.Logger
	UI        fs.FS  // embedded frontend (may be nil in tests)
	Shutdown  func() // requests a graceful shutdown
	Started   time.Time
}

// Server holds the HTTP handlers.
type Server struct {
	Deps
	closing      chan struct{}
	internal     http.Handler // router used for employees' own requests (see Call)
	internalOnce sync.Once
	lastActivity atomic.Int64 // unix nano of the last API request
	terminalMu   sync.Mutex
	terminals    map[string]int
}

// New builds a Server.
func New(d Deps) *Server {
	if d.Processes == nil {
		d.Processes = executor.NewProcessRegistry()
	}
	if d.Storage == nil {
		d.Storage = storage.New("")
	}
	if d.Clusters == nil {
		d.Clusters = clusters.NewRegistry(clusters.KindProvider{})
	}
	if d.Kind == (clusters.KindOperations{}) {
		d.Kind = clusters.NewKindOperations()
	}
	if d.Terminal == nil {
		d.Terminal = labterminal.NewKubectlStarter()
	}
	s := &Server{Deps: d, closing: make(chan struct{}), terminals: make(map[string]int)}
	s.Agent = agent.New(d.DB, s, d.Log)
	if d.Runner != nil {
		d.Runner.SetAgent(s.Agent)
	}
	s.lastActivity.Store(time.Now().UnixNano())
	return s
}

// LastActivity is when a client last made a request.
func (s *Server) LastActivity() time.Time { return time.Unix(0, s.lastActivity.Load()) }

// Handler returns the full application handler.
func (s *Server) Handler() http.Handler {
	r := chi.NewRouter()
	r.Use(s.requestID, s.recoverer, s.logger, s.hostCheck, s.securityHeaders)
	r.Route("/api", func(api chi.Router) {
		api.Use(s.track, s.originCheck)
		api.Get("/healthz", s.health)
		s.mountAuth(api)
		api.Group(func(p chi.Router) {
			p.Use(s.requireAuth, s.csrf)
			s.mountGlobal(p)
			p.Route("/w/{wid}", func(w chi.Router) {
				w.Use(s.workspaceScope)
				s.mountWorkspace(w)
			})
		})
		api.NotFound(func(w http.ResponseWriter, r *http.Request) { writeError(w, r, apperr.NotFound("Endpoint")) })
		api.MethodNotAllowed(func(w http.ResponseWriter, r *http.Request) {
			writeError(w, r, apperr.New(405, "METHOD_NOT_ALLOWED", "Method not allowed"))
		})
	})
	if s.UI != nil {
		r.Handle("/*", s.spa())
	}
	return r
}

type ctxKey int

const (
	keyPrincipal ctxKey = iota
	keyWorkspace
	keyRequestID
)

func (s *Server) requestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := uuid.NewString()
		w.Header().Set("X-Request-Id", id)
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), keyRequestID, id)))
	})
}

func requestIDOf(r *http.Request) string {
	id, _ := r.Context().Value(keyRequestID).(string)
	return id
}

func (s *Server) recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil && rec != http.ErrAbortHandler {
				s.Log.Error("panic", "panic", rec, "path", r.URL.Path, "request", requestIDOf(r))
				writeError(w, r, apperr.New(500, "INTERNAL", "Something went wrong."))
			}
		}()
		next.ServeHTTP(w, r)
	})
}

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(code int) { w.status = code; w.ResponseWriter.WriteHeader(code) }

// Hijack lets WebSocket upgrades pass through the logging wrapper.
func (w *statusWriter) Hijack() (net.Conn, *bufioRW, error) { return hijack(w.ResponseWriter) }

// Unwrap exposes the underlying writer to http.ResponseController.
func (w *statusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (s *Server) logger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w, status: 200}
		next.ServeHTTP(sw, r)
		if strings.HasPrefix(r.URL.Path, "/api/") || sw.status >= 400 {
			s.Log.Info("request", "method", r.Method, "path", r.URL.Path, "status", sw.status, "ms", time.Since(start).Milliseconds(), "request", requestIDOf(r))
		}
	})
}

func (s *Server) track(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/healthz" {
			s.lastActivity.Store(time.Now().UnixNano())
		}
		next.ServeHTTP(w, r)
	})
}

// hostCheck defends against DNS rebinding: only loopback hostnames (or the configured address) may address the service.
func (s *Server) hostCheck(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !s.Config.AllowNonLoopback {
			host := r.Host
			if h, _, err := net.SplitHostPort(host); err == nil {
				host = h
			}
			if !config.IsLoopbackHost(host) {
				writeError(w, r, apperr.Forbidden("Relay only answers requests addressed to a loopback host."))
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "same-origin")
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		if !strings.HasPrefix(r.URL.Path, "/api/") {
			h.Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) originAllowed(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		fetch := r.Header.Get("Sec-Fetch-Site")
		return fetch == "" || fetch == "same-origin" || fetch == "none"
	}
	if i := strings.Index(origin, "://"); i >= 0 && origin[i+3:] == r.Host {
		return true
	}
	for _, o := range s.Config.AllowedOrigins {
		if strings.EqualFold(strings.TrimSpace(o), origin) {
			return true
		}
	}
	return false
}

// originCheck rejects cross-origin state-changing requests. Safe methods and the CLI bearer token are exempt.
func (s *Server) originCheck(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
		default:
			if !strings.HasPrefix(r.Header.Get("Authorization"), "Bearer ") && !s.originAllowed(r) {
				writeError(w, r, apperr.Forbidden("Cross-origin request blocked."))
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

// csrf requires the per-session token on state-changing requests made with a cookie session.
func (s *Server) csrf(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := principalOf(r)
		switch r.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
		default:
			if p != nil && p.Via == "session" && !constantEq(r.Header.Get("X-CSRF-Token"), p.CSRFToken()) {
				writeError(w, r, apperr.Forbidden("Missing or invalid CSRF token."))
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

const cookieName = "relay_session"

func (s *Server) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p, err := s.authenticate(r)
		if err != nil || p == nil {
			writeError(w, r, apperr.Unauthorized("Sign in to continue."))
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), keyPrincipal, p)))
	})
}

func (s *Server) authenticate(r *http.Request) (*auth.Principal, error) {
	if ic := internalOf(r); ic != nil {
		return ic.Principal, nil
	}
	if h := r.Header.Get("Authorization"); strings.HasPrefix(h, "Bearer ") {
		return s.Auth.AuthenticateCLI(r.Context(), strings.TrimPrefix(h, "Bearer "))
	}
	c, err := r.Cookie(cookieName)
	if err != nil {
		return nil, auth.ErrUnauthenticated
	}
	return s.Auth.Authenticate(r.Context(), c.Value)
}

func principalOf(r *http.Request) *auth.Principal {
	p, _ := r.Context().Value(keyPrincipal).(*auth.Principal)
	return p
}

// workspaceScope loads the workspace and verifies the caller is a member. Non-members get 404, not 403.
func (s *Server) workspaceScope(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := principalOf(r)
		wid := chi.URLParam(r, "wid")
		ws, err := s.DB.R.GetWorkspace(r.Context(), wid)
		if err != nil || p.User.ID == "" {
			writeError(w, r, apperr.NotFound("Workspace"))
			return
		}
		if _, err := s.DB.R.GetMembership(r.Context(), store.GetMembershipParams{WorkspaceID: wid, UserID: p.User.ID}); err != nil {
			writeError(w, r, apperr.NotFound("Workspace"))
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), keyWorkspace, &ws)))
	})
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{"ok": true, "service": "relay", "version": Version})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	if v != nil {
		_ = json.NewEncoder(w).Encode(v)
	}
}

// writeError renders the consistent error envelope: {"error":{"code","message","requestId","details"}}.
func writeError(w http.ResponseWriter, r *http.Request, e *apperr.Error) {
	body := map[string]any{"code": e.Code, "message": e.Message, "requestId": requestIDOf(r)}
	if e.Details != nil {
		body["details"] = e.Details
	}
	writeJSON(w, e.Status, map[string]any{"error": body})
}

// Close tells open WebSocket connections to shut down cleanly.
func (s *Server) Close() {
	select {
	case <-s.closing:
	default:
		close(s.closing)
	}
}
