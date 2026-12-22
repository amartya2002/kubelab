// Package demo seeds and resets sample data. First-run setup loads the demo automatically;
// Settings and `relay demo seed` can restore it after removal. Fixtures stay behind the backend.
package demo

import (
	"context"
	"fmt"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/auth"
	"github.com/psylog/relay/internal/db"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/store"
	"github.com/psylog/relay/internal/workspaces"
)

// Seeder creates and removes demo data.
type Seeder struct {
	DB      *db.DB
	Bus     *events.Bus
	Auth    *auth.Service
	DataDir string
	// StopWorkspace cancels running executions of a workspace before it is removed.
	StopWorkspace func(ctx context.Context, workspaceID string)
}

// Result describes what seeding did. Email and Password are set only when an owner account was created.
type Result struct {
	WorkspaceID   string `json:"workspaceId"`
	WorkspaceName string `json:"workspaceName"`
	CreatedUser   bool   `json:"createdUser"`
	Email         string `json:"email,omitempty"`
	Password      string `json:"password,omitempty"`
}

// Seed adds a demo workspace for userID, creating a generated-password owner account when no user exists yet.
func (s *Seeder) Seed(ctx context.Context, userID string) (Result, error) {
	var res Result
	if userID == "" {
		n, err := s.DB.R.CountUsers(ctx)
		if err != nil {
			return res, err
		}
		if n > 0 {
			u, err := s.DB.R.GetFirstUser(ctx)
			if err != nil {
				return res, err
			}
			userID = u.ID
		} else {
			pw, err := auth.RandomToken(12)
			if err != nil {
				return res, err
			}
			u, err := s.Auth.CreateOwner(ctx, "Demo Owner", "demo@relay.local", pw)
			if err != nil {
				return res, err
			}
			userID, res.CreatedUser, res.Email, res.Password = u.ID, true, u.Email, pw
		}
	}
	existing, err := s.DB.R.ListDemoWorkspaces(ctx)
	if err != nil {
		return res, err
	}
	if len(existing) > 0 {
		return res, apperr.Conflict("Demo data already exists. Run `relay demo reset` first to remove it.")
	}
	ws, err := workspaces.Create(ctx, s.Bus, userID, "Lumen Corp", "Lumen Corp is a digital agency: client projects, side projects and the team behind them. Sample data from `relay demo seed`.", true)
	if err != nil {
		return res, err
	}
	if err := s.populate(ctx, ws, userID); err != nil {
		_ = s.DB.Tx(ctx, func(q *store.Queries) error { return q.DeleteWorkspace(ctx, ws.ID) })
		return res, fmt.Errorf("seed demo data: %w", err)
	}
	res.WorkspaceID, res.WorkspaceName = ws.ID, ws.Name
	return res, nil
}

// Reset removes every demo workspace and everything in it.
func (s *Seeder) Reset(ctx context.Context) (int, error) {
	list, err := s.DB.R.ListDemoWorkspaces(ctx)
	if err != nil {
		return 0, err
	}
	for _, ws := range list {
		if s.StopWorkspace != nil {
			s.StopWorkspace(ctx, ws.ID)
		}
		if err := s.DB.Tx(ctx, func(q *store.Queries) error { return q.DeleteWorkspace(ctx, ws.ID) }); err != nil {
			return 0, err
		}
	}
	return len(list), nil
}

func ptr(s string) *string { return &s }
