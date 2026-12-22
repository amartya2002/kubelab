package api

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/agent"
	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/auth"
)

// internalCall marks a request that Relay makes to itself for an employee. It travels in the request context,
// which an HTTP client cannot set, so only in-process code can produce one.
type internalCall struct {
	Principal *auth.Principal
	Actor     agent.Actor
}

const keyInternal ctxKey = 100

func internalOf(r *http.Request) *internalCall {
	ic, _ := r.Context().Value(keyInternal).(*internalCall)
	return ic
}

type recorder struct {
	h      http.Header
	status int
	buf    bytes.Buffer
}

func (r *recorder) Header() http.Header         { return r.h }
func (r *recorder) WriteHeader(code int)        { r.status = code }
func (r *recorder) Write(b []byte) (int, error) { return r.buf.Write(b) }

// Call implements agent.Caller: it runs a request through the normal router as the workspace owner, so employees'
// actions get exactly the validation, events and activity feed entries a person's would.
func (s *Server) Call(ctx context.Context, workspaceID string, actor agent.Actor, method, path string, body any) (int, []byte, error) {
	ws, err := s.DB.R.GetWorkspace(ctx, workspaceID)
	if err != nil {
		return 0, nil, fmt.Errorf("load workspace: %w", err)
	}
	owner, err := s.DB.R.GetUser(ctx, ws.CreatedBy)
	if err != nil {
		return 0, nil, fmt.Errorf("load workspace owner: %w", err)
	}
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return 0, nil, err
		}
		rd = bytes.NewReader(b)
	}
	ic := &internalCall{Principal: &auth.Principal{User: owner, Via: "agent"}, Actor: actor}
	req, err := http.NewRequestWithContext(context.WithValue(ctx, keyInternal, ic), method, "http://127.0.0.1/api/w/"+workspaceID+path, rd)
	if err != nil {
		return 0, nil, err
	}
	req.Host = "127.0.0.1"
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	s.internalOnce.Do(func() { s.internal = s.Handler() })
	rec := &recorder{h: http.Header{}, status: 200}
	s.internal.ServeHTTP(rec, req)
	return rec.status, rec.buf.Bytes(), nil
}

func (s *Server) mountAgent(r chi.Router) {
	r.Get("/agent-policy", s.get(func(c *Ctx) (any, error) {
		return map[string]any{"policy": s.Agent.Policy(c.R.Context(), c.WID()), "capabilities": agent.Catalog}, nil
	}))
	r.Put("/agent-policy", s.act(func(c *Ctx) (any, error) {
		if c.P.Via == "agent" {
			return nil, apperr.Forbidden("Employees cannot change their own permissions.")
		}
		if c.WS.CreatedBy != c.P.User.ID {
			return nil, apperr.Forbidden("Only the workspace owner can change what employees may do.")
		}
		p := agent.Default()
		if err := c.Bind(&p); err != nil {
			return nil, err
		}
		saved, err := s.Agent.SavePolicy(c.R.Context(), c.WID(), p)
		return map[string]any{"policy": saved, "capabilities": agent.Catalog}, err
	}))
	r.Get("/agent-actions", s.get(func(c *Ctx) (any, error) {
		limit, _ := c.Page()
		rows, err := s.Agent.Recent(c.R.Context(), c.WID(), limit)
		return map[string]any{"items": nz(rows)}, err
	}))
}
