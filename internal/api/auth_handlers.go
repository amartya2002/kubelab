package api

import (
	"database/sql"
	"errors"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/auth"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
	"github.com/psylog/relay/internal/workspaces"
)

type userView struct {
	ID        string `json:"id"`
	Email     string `json:"email"`
	Name      string `json:"name"`
	CreatedAt string `json:"createdAt"`
}

func toUserView(u store.User) userView {
	return userView{ID: u.ID, Email: u.Email, Name: u.Name, CreatedAt: u.CreatedAt}
}

func (s *Server) mountAuth(r chi.Router) {
	r.Get("/auth/status", s.wrapAnon(func(c *Ctx) (any, error) {
		setup, err := s.Auth.NeedsSetup(c.R.Context())
		if err != nil {
			return nil, err
		}
		p, _ := s.authenticate(c.R)
		return map[string]any{"setupRequired": setup, "authenticated": p != nil && p.User.ID != ""}, nil
	}))
	r.Post("/auth/setup", s.wrapAnon(s.setup))
	r.Post("/auth/login", s.wrapAnon(s.login))
}

// wrapAnon wraps a handler that runs without a signed-in user.
func (s *Server) wrapAnon(fn func(c *Ctx) (any, error)) http.HandlerFunc { return s.wrap(200, fn) }

func (s *Server) setCookie(w http.ResponseWriter, r *http.Request, token string, expires time.Time) {
	secure := s.Config.CookieSecure == "always" || (s.Config.CookieSecure == "auto" && (r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https"))
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: token, Path: "/", HttpOnly: true, Secure: secure, SameSite: http.SameSiteStrictMode, Expires: expires, MaxAge: int(time.Until(expires).Seconds())})
}

func clearCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: "", Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: -1})
}

func clientIP(r *http.Request) string {
	h, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return h
}

type setupBody struct {
	Name          string `json:"name" validate:"required,min=1,max=100"`
	Email         string `json:"email" validate:"required,email,max=200"`
	Password      string `json:"password" validate:"required,min=10,max=200"`
	WorkspaceName string `json:"workspaceName" validate:"omitempty,max=100"`
}

func (s *Server) setup(c *Ctx) (any, error) {
	var b setupBody
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	ctx := c.R.Context()
	user, err := s.Auth.CreateOwner(ctx, b.Name, b.Email, b.Password)
	if errors.Is(err, auth.ErrSetupDone) {
		return nil, apperr.Conflict("KubeLab is already set up. Sign in instead.")
	}
	if errors.Is(err, auth.ErrWeakPassword) {
		return nil, apperr.Field("password", err.Error())
	}
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(b.WorkspaceName) != "" {
		if _, err := s.createWorkspace(ctx, user.ID, strings.TrimSpace(b.WorkspaceName), "", false); err != nil {
			return nil, err
		}
	} else {
		if _, err := s.createWorkspace(ctx, user.ID, "My KubeLab", "", false); err != nil {
			return nil, err
		}
	}
	return s.startSession(c, user)
}

func (s *Server) startSession(c *Ctx, user store.User) (any, error) {
	sess, token, err := s.Auth.NewSession(c.R.Context(), user.ID, c.R.UserAgent())
	if err != nil {
		return nil, err
	}
	exp, _ := ids.Parse(sess.ExpiresAt)
	s.setCookie(c.W, c.R, token, exp)
	return s.sessionBody(c, user, sess.CsrfToken)
}

func (s *Server) sessionBody(c *Ctx, user store.User, csrf string) (any, error) {
	wss, err := s.DB.R.ListWorkspacesForUser(c.R.Context(), user.ID)
	if err != nil {
		return nil, err
	}
	if wss == nil {
		wss = []store.Workspace{}
	}
	return map[string]any{"user": toUserView(user), "workspaces": wss, "csrfToken": csrf}, nil
}

type loginBody struct {
	Email    string `json:"email" validate:"required,max=200"`
	Password string `json:"password" validate:"required,max=200"`
}

func (s *Server) login(c *Ctx) (any, error) {
	var b loginBody
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	sess, token, user, err := s.Auth.Login(c.R.Context(), b.Email, b.Password, clientIP(c.R), c.R.UserAgent())
	switch {
	case errors.Is(err, auth.ErrRateLimited):
		return nil, apperr.New(429, "RATE_LIMITED", err.Error())
	case errors.Is(err, auth.ErrInvalidCredentials):
		return nil, apperr.Unauthorized("Invalid email or password.")
	case err != nil:
		return nil, err
	}
	exp, _ := ids.Parse(sess.ExpiresAt)
	s.setCookie(c.W, c.R, token, exp)
	return s.sessionBody(c, user, sess.CsrfToken)
}

func (s *Server) createWorkspace(ctx contextT, userID, name, description string, demo bool) (store.Workspace, error) {
	return workspaces.Create(ctx, s.Bus, userID, name, description, demo)
}

func (s *Server) mountGlobalAuth(r chi.Router) {
	r.Get("/auth/me", s.get(func(c *Ctx) (any, error) {
		if c.P.User.ID == "" {
			return nil, apperr.Unauthorized("Sign in to continue.")
		}
		return s.sessionBody(c, c.P.User, c.P.CSRFToken())
	}))
	r.Post("/auth/logout", s.act(func(c *Ctx) (any, error) {
		if c.P.Session != nil {
			_ = s.Auth.Revoke(c.R.Context(), c.P.Session.ID, c.P.User.ID)
		}
		clearCookie(c.W)
		return map[string]any{"ok": true}, nil
	}))
	r.Get("/auth/sessions", s.get(func(c *Ctx) (any, error) {
		rows, err := s.DB.R.ListSessions(c.R.Context(), c.P.User.ID)
		if err != nil {
			return nil, err
		}
		type view struct {
			ID         string `json:"id"`
			UserAgent  string `json:"userAgent"`
			CreatedAt  string `json:"createdAt"`
			LastSeenAt string `json:"lastSeenAt"`
			ExpiresAt  string `json:"expiresAt"`
			Current    bool   `json:"current"`
		}
		out := []view{}
		for _, r := range rows {
			out = append(out, view{r.ID, r.UserAgent, r.CreatedAt, r.LastSeenAt, r.ExpiresAt, c.P.Session != nil && c.P.Session.ID == r.ID})
		}
		return map[string]any{"sessions": out}, nil
	}))
	r.Delete("/auth/sessions/{id}", s.get(func(c *Ctx) (any, error) {
		if err := s.Auth.Revoke(c.R.Context(), c.Param("id"), c.P.User.ID); err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return nil, apperr.NotFound("Session")
			}
			return nil, err
		}
		if c.P.Session != nil && c.P.Session.ID == c.Param("id") {
			clearCookie(c.W)
		}
		return noContent{}, nil
	}))
	r.Post("/auth/sessions/revoke-others", s.act(func(c *Ctx) (any, error) {
		keep := ""
		if c.P.Session != nil {
			keep = c.P.Session.ID
		}
		if err := s.DB.W.RevokeOtherSessions(c.R.Context(), store.RevokeOtherSessionsParams{UserID: c.P.User.ID, ID: keep}); err != nil {
			return nil, err
		}
		return map[string]any{"ok": true}, nil
	}))
	r.Post("/auth/password/change", s.act(func(c *Ctx) (any, error) {
		var b struct {
			CurrentPassword string `json:"currentPassword" validate:"required,max=200"`
			NewPassword     string `json:"newPassword" validate:"required,min=10,max=200"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		err := s.Auth.ChangePassword(c.R.Context(), c.P, b.CurrentPassword, b.NewPassword)
		switch {
		case errors.Is(err, auth.ErrInvalidCredentials):
			return nil, apperr.Field("currentPassword", "is incorrect")
		case errors.Is(err, auth.ErrWeakPassword):
			return nil, apperr.Field("newPassword", err.Error())
		case err != nil:
			return nil, err
		}
		return map[string]any{"ok": true}, nil
	}))
	r.Patch("/auth/profile", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Name  string `json:"name" validate:"required,min=1,max=100"`
			Email string `json:"email" validate:"required,email,max=200"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		u, err := s.DB.W.UpdateUserProfile(c.R.Context(), store.UpdateUserProfileParams{Name: strings.TrimSpace(b.Name), Email: strings.ToLower(strings.TrimSpace(b.Email)), ID: c.P.User.ID})
		if err != nil {
			return nil, err
		}
		return map[string]any{"user": toUserView(u)}, nil
	}))
}
