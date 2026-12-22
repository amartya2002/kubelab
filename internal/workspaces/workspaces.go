// Package workspaces creates workspaces with their default records.
package workspaces

import (
	"context"
	"regexp"
	"strconv"
	"strings"

	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

var slugRe = regexp.MustCompile(`[^a-z0-9]+`)

// Create makes a workspace owned by userID, with default CRM stages, in one transaction.
func Create(ctx context.Context, bus *events.Bus, userID, name, description string, demo bool) (store.Workspace, error) {
	base := strings.Trim(slugRe.ReplaceAllString(strings.ToLower(name), "-"), "-")
	if base == "" {
		base = "workspace"
	}
	var out store.Workspace
	err := bus.Tx(ctx, func(tx *events.Tx) error {
		slug := base
		for i := 2; ; i++ {
			n, err := tx.Q.WorkspaceSlugExists(ctx, slug)
			if err != nil {
				return err
			}
			if n == 0 {
				break
			}
			slug = base + "-" + strconv.Itoa(i)
		}
		ws, err := tx.Q.CreateWorkspace(ctx, store.CreateWorkspaceParams{ID: ids.New(ids.Workspace), Name: name, Slug: slug, Description: description,
			Settings: jsonx.Of(map[string]any{}), IsDemo: demo, CreatedBy: userID})
		if err != nil {
			return err
		}
		if err := tx.Q.AddWorkspaceMember(ctx, store.AddWorkspaceMemberParams{WorkspaceID: ws.ID, UserID: userID, Role: "owner"}); err != nil {
			return err
		}
		if !demo {
			if _, err := tx.Q.CreateEmployee(ctx, store.CreateEmployeeParams{
				ID: ids.New(ids.Employee), WorkspaceID: ws.ID,
				Name: "Relay Assistant", Role: "Workspace assistant", Bio: "Helps set up the workspace.",
				Responsibilities: "Create teams, employees, projects and tasks, and create or delete files and folders when asked.",
				Instructions:     "Manage this workspace for the owner. Use Relay actions to create teams and employees as asked, then say what you created.",
				CanEditFiles:     true, AvatarColor: "#6366f1",
			}); err != nil {
				return err
			}
		}
		for i, st := range []struct{ name, kind string }{{"Lead", "open"}, {"Qualified", "open"}, {"Proposal", "open"}, {"Negotiation", "open"}, {"Won", "won"}, {"Lost", "lost"}} {
			if _, err := tx.Q.CreateStage(ctx, store.CreateStageParams{ID: ids.New(ids.Stage), WorkspaceID: ws.ID, Name: st.name, Position: int64(i), Kind: st.kind}); err != nil {
				return err
			}
		}
		out = ws
		_, err = tx.Emit(events.New{WorkspaceID: ws.ID, Type: "workspace.created", ActorType: "user", ActorID: userID, Activity: true, Summary: "Workspace created: " + ws.Name, Payload: ws})
		return err
	})
	return out, err
}
