package orchestrator

import (
	"context"
	"fmt"
	"strings"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/store"
)

// DraftRequest asks an employee to write a document about a conversation.
type DraftRequest struct {
	WorkspaceID    string
	ConversationID string
	UserID         string
	EmployeeID     string // optional; defaults to the first participant
	Instruction    string // the prompt template, already filled in
	Kind           string // artifact type, used by the mock to shape its output
}

const maxTranscript = 24000

// transcript renders the conversation's text messages for a draft prompt (most recent last, bounded).
func (r *Runner) transcript(ctx context.Context, conv store.Conversation, names map[string]string) string {
	rows, err := r.db.R.ListMessages(ctx, store.ListMessagesParams{ConversationID: conv.ID, Lim: 80})
	if err != nil {
		return ""
	}
	var lines []string
	for i := len(rows) - 1; i >= 0; i-- { // ListMessages is newest first
		m := rows[i]
		if m.Kind != "text" || strings.TrimSpace(m.Content) == "" {
			continue
		}
		who := "User"
		if m.AuthorType == "employee" {
			who = names[m.AuthorID]
			if who == "" {
				who = "Employee"
			}
		}
		lines = append(lines, who+": "+strings.TrimSpace(m.Content))
	}
	out := strings.Join(lines, "\n\n")
	if len(out) > maxTranscript {
		out = "…" + out[len(out)-maxTranscript:]
	}
	return out
}

// sessionHoldsConversation reports whether the employee's real provider session already has this conversation in it.
func (r *Runner) sessionHoldsConversation(ctx context.Context, conv store.Conversation, emp store.Employee) bool {
	var project *store.Project
	if conv.ProjectID != "" {
		if p, err := r.db.R.GetProject(ctx, store.GetProjectParams{WorkspaceID: conv.WorkspaceID, ID: conv.ProjectID}); err == nil {
			project = &p
		}
	}
	ws, _ := r.db.R.GetWorkspace(ctx, conv.WorkspaceID)
	provider, _, _ := effectiveConfig(conv, project, ws)
	if provider == "mock" {
		return false
	}
	sess, err := r.db.R.FindProviderSession(ctx, store.FindProviderSessionParams{ConversationID: conv.ID, EmployeeID: emp.ID, Provider: provider})
	return err == nil && sess.ExternalID != ""
}

// StartDraft starts an execution that writes a document from the conversation. It goes through the same
// executor, provider session and status machinery as a normal turn; only the output is handled differently.
func (r *Runner) StartDraft(ctx context.Context, req DraftRequest) (store.Execution, error) {
	conv, err := r.db.R.GetConversation(ctx, store.GetConversationParams{WorkspaceID: req.WorkspaceID, ID: req.ConversationID})
	if err != nil {
		return store.Execution{}, apperr.NotFound("Conversation")
	}
	parts, err := r.db.R.ListConversationParticipants(ctx, conv.ID)
	if err != nil {
		return store.Execution{}, err
	}
	if len(parts) == 0 {
		return store.Execution{}, apperr.Invalid("Add at least one employee to this conversation first.")
	}
	emp := parts[0]
	names := map[string]string{}
	for _, p := range parts {
		names[p.ID] = p.Name
		if p.ID == req.EmployeeID {
			emp = p
		}
	}
	if emp.Status == "offline" {
		return store.Execution{}, apperr.Conflict(emp.Name + " is offline.")
	}
	prompt := strings.TrimSpace(req.Instruction)
	if r.sessionHoldsConversation(ctx, conv, emp) {
		// The provider session already contains this conversation; pasting a transcript would pay for it twice.
		prompt += "\n\nBase this on our conversation so far."
	} else if t := r.transcript(ctx, conv, names); t != "" {
		prompt += "\n\nConversation so far:\n\n" + t
	} else {
		prompt += "\n\n(The conversation has no messages yet.)"
	}
	var exec store.Execution
	err = r.bus.Tx(ctx, func(tx *events.Tx) error {
		var err error
		exec, err = r.createExecutionTx(ctx, tx, execSpec{Conv: conv, Emp: emp, Prompt: prompt, Scenario: "artifact:" + req.Kind, Attempt: 1, Purpose: "artifact", CreatedBy: "user:" + req.UserID})
		return err
	})
	if err != nil {
		return store.Execution{}, err
	}
	r.launch(exec.ID)
	return exec, nil
}

// CleanupTemporary deletes temporary conversations whose lifetime has passed and that have no work running.
func (r *Runner) CleanupTemporary(ctx context.Context, now string) (int, error) {
	rows, err := r.db.R.ListExpiredTemporaryConversations(ctx, &now)
	if err != nil {
		return 0, err
	}
	active, _ := r.db.R.CountActiveExecutionsAll(ctx)
	_ = active
	removed := 0
	for _, cv := range rows {
		busy, _ := r.db.R.ListActiveExecutions(ctx, cv.WorkspaceID)
		skip := false
		for _, e := range busy {
			skip = skip || e.ConversationID == cv.ID
		}
		if skip {
			continue
		}
		r.CloseConversationSessions(ctx, cv.WorkspaceID, cv.ID)
		if _, err := r.db.W.DeleteConversation(ctx, store.DeleteConversationParams{WorkspaceID: cv.WorkspaceID, ID: cv.ID}); err != nil {
			r.log.Warn("delete expired temporary conversation", "id", cv.ID, "err", err)
			continue
		}
		removed++
	}
	return removed, nil
}

var _ = fmt.Sprintf
