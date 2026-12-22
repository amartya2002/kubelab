package workspaces

import (
	"context"
	"log/slog"
	"path/filepath"
	"testing"

	"github.com/psylog/relay/internal/db"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/store"
)

func TestCreateAddsRelayAssistant(t *testing.T) {
	ctx := context.Background()
	d, err := db.Open(ctx, filepath.Join(t.TempDir(), "relay.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = d.Close() })
	if _, err := d.W.CreateUser(ctx, store.CreateUserParams{ID: "usr_owner", Email: "owner@example.test", Name: "Owner", PasswordHash: "hash"}); err != nil {
		t.Fatal(err)
	}

	ws, err := Create(ctx, events.NewBus(d, slog.Default()), "usr_owner", "Workspace", "", false)
	if err != nil {
		t.Fatal(err)
	}
	employees, err := d.R.ListEmployees(ctx, store.ListEmployeesParams{WorkspaceID: ws.ID})
	if err != nil {
		t.Fatal(err)
	}
	if len(employees) != 1 || employees[0].Name != "Relay Assistant" {
		t.Fatalf("employees = %#v, want Relay Assistant", employees)
	}
}
