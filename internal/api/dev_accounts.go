package api

import (
	"context"
	"database/sql"
	"errors"
	"os"

	"github.com/psylog/relay/internal/auth"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
)

// DevAccount is a fixed local-testing login. Keep in sync with apps/web/src/features/auth/lib/dev-accounts.ts.
type DevAccount struct{ Name, Email, Password string }

// DevAccounts are created only when KUBELAB_DEV_ACCOUNTS=1 (set by deploy/dev.sh). Never enable it in production.
// The admin password comes from KUBELAB_DEV_ADMIN_PASSWORD; it is never stored in source.
func devAccounts() ([]DevAccount, error) {
	pw := os.Getenv("KUBELAB_DEV_ADMIN_PASSWORD")
	if pw == "" {
		return nil, errors.New("KUBELAB_DEV_ADMIN_PASSWORD must be set when KUBELAB_DEV_ACCOUNTS=1")
	}
	return []DevAccount{{Name: "Admin", Email: "admin@kubelab.local", Password: pw}}, nil
}

// EnsureDevAccounts creates each dev account if missing, resets its password to the known value,
// and makes sure it belongs to at least one workspace.
func (s *Server) EnsureDevAccounts(ctx context.Context) error {
	if os.Getenv("KUBELAB_DEV_ACCOUNTS") != "1" {
		return nil
	}
	accounts, err := devAccounts()
	if err != nil {
		return err
	}
	for _, a := range accounts {
		hash, err := auth.HashPassword(a.Password)
		if err != nil {
			return err
		}
		user, err := s.DB.W.GetUserByEmail(ctx, a.Email)
		switch {
		case errors.Is(err, sql.ErrNoRows):
			user, err = s.DB.W.CreateUser(ctx, store.CreateUserParams{ID: ids.New("usr"), Email: a.Email, Name: a.Name, PasswordHash: hash})
			if err != nil {
				return err
			}
		case err != nil:
			return err
		default:
			if err := s.DB.W.UpdateUserPassword(ctx, store.UpdateUserPasswordParams{PasswordHash: hash, ID: user.ID}); err != nil {
				return err
			}
		}
		wss, err := s.DB.W.ListWorkspacesForUser(ctx, user.ID)
		if err != nil {
			return err
		}
		if len(wss) == 0 {
			if _, err := s.createWorkspace(ctx, user.ID, "My KubeLab", "", false); err != nil {
				return err
			}
		}
		if s.Log != nil {
			s.Log.Info("dev account ready", "email", a.Email)
		}
	}
	return nil
}
