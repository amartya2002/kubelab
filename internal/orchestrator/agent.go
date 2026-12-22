package orchestrator

import (
	"context"
	"strings"

	"github.com/psylog/relay/internal/agent"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// runAgentActions carries out the Relay actions an employee asked for in a finished run, then tells the
// conversation what happened (including anything refused). It runs after the run is recorded as complete,
// so an employee asked to act in return is not seen as busy with this one.
func (r *Runner) runAgentActions(ctx context.Context, exec store.Execution, e *env) {
	e.mu.Lock()
	calls := e.calls
	e.mu.Unlock()
	if r.agent == nil || len(calls) == 0 {
		return
	}
	results := r.agent.Execute(ctx, agent.Run{WorkspaceID: exec.WorkspaceID, ExecutionID: exec.ID, EmployeeID: exec.EmployeeID, EmployeeName: e.emp.Name,
		ConversationID: exec.ConversationID, ProjectID: exec.ProjectID, Calls: calls})
	var lines []string
	for _, res := range results {
		switch res.Status {
		case "done":
			lines = append(lines, "✓ "+e.emp.Name+" "+res.Message)
		case "blocked":
			lines = append(lines, "✕ Not allowed: "+res.Message)
		default:
			lines = append(lines, "✕ "+e.emp.Name+" could not do “"+res.Action+"”: "+res.Message)
		}
	}
	err := r.bus.Tx(ctx, func(tx *events.Tx) error {
		msg, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: exec.WorkspaceID, ConversationID: exec.ConversationID,
			AuthorType: "system", Kind: "system", Content: strings.Join(lines, "\n"), Status: "complete", ExecutionID: ptr(exec.ID), Metadata: jsonx.Of(map[string]any{"agentActions": results})})
		if err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: exec.WorkspaceID, Type: events.MessageCreated, ProjectID: exec.ProjectID, ConversationID: exec.ConversationID,
			EmployeeID: exec.EmployeeID, ExecutionID: exec.ID, Payload: msg})
		return err
	})
	if err != nil {
		r.log.Warn("post agent action results", "execution", exec.ID, "err", err)
	}
}
