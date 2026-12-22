package orchestrator

import (
	"context"
	"fmt"
	"strings"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// ScenarioInfo describes a demo scenario for the demo controls.
type ScenarioInfo struct {
	ID          string `json:"id"`
	Letter      string `json:"letter"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Needs       string `json:"needs"`
}

// Scenarios lists the available demo scenarios.
func Scenarios() []ScenarioInfo {
	return []ScenarioInfo{
		{executor.ScenarioSingle, "A", "Single employee", "Ask a backend engineer to build an authentication module and watch the stream, activity steps and summary.", "A backend engineer"},
		{executor.ScenarioHandoff, "B", "Handoff", "An engineer asks a reviewer to review a component. A task is created, the reviewer works, findings are recorded and the engineer is notified.", "A backend engineer and a reviewer"},
		{executor.ScenarioConcurrent, "C", "Concurrent work", "A backend engineer and a designer work in parallel with overlapping timelines.", "A backend engineer and a designer"},
		{executor.ScenarioBlocked, "D", "Blocked task", "An employee blocks and asks for clarification. Resolve the blocker to let the work continue.", "Any employee"},
		{executor.ScenarioFailure, "E", "Execution failure", "An execution fails with a recorded reason. Retry it and it succeeds.", "Any employee"},
		{executor.ScenarioContext, "F", "Context update", "An employee publishes a project decision and a teammate receives a context-change event.", "Two employees"},
	}
}

func roleMatch(role string, words ...string) bool {
	r := strings.ToLower(role)
	for _, w := range words {
		if strings.Contains(r, w) {
			return true
		}
	}
	return false
}

func first(emps []store.Employee, words ...string) *store.Employee {
	for i := range emps {
		if roleMatch(emps[i].Role, words...) {
			return &emps[i]
		}
	}
	return nil
}

var (
	backendWords = []string{"back", "engineer", "develop", "platform"}
	reviewWords  = []string{"review"}
	designWords  = []string{"design", "front", "ux", "ui"}
)

// ScenarioRequest triggers a demo scenario in a conversation.
type ScenarioRequest struct {
	WorkspaceID    string
	ConversationID string
	UserID         string
	Scenario       string
}

// StartScenario posts a scripted user message and starts the matching mock executions.
// Employees the scenario needs are added to the conversation from the workspace when missing.
func (r *Runner) StartScenario(ctx context.Context, req ScenarioRequest) (TurnResult, error) {
	conv, err := r.db.R.GetConversation(ctx, store.GetConversationParams{WorkspaceID: req.WorkspaceID, ID: req.ConversationID})
	if err != nil {
		return TurnResult{}, apperr.NotFound("Conversation")
	}
	parts, err := r.db.R.ListConversationParticipants(ctx, conv.ID)
	if err != nil {
		return TurnResult{}, err
	}
	all, err := r.db.R.ListEmployees(ctx, store.ListEmployeesParams{WorkspaceID: req.WorkspaceID})
	if err != nil {
		return TurnResult{}, err
	}
	find := func(words ...string) (store.Employee, error) {
		if e := first(parts, words...); e != nil {
			return *e, nil
		}
		if e := first(all, words...); e != nil {
			return *e, nil
		}
		return store.Employee{}, apperr.Invalid(fmt.Sprintf("This scenario needs an employee whose role matches %q. Create one first.", words[0]))
	}
	var lead store.Employee
	var extra []store.Employee
	prompts := map[string]string{}
	var content string
	switch req.Scenario {
	case executor.ScenarioSingle:
		lead, err = find(backendWords...)
		content = fmt.Sprintf("@%s build an authentication module for this project", lead.Name)
	case executor.ScenarioHandoff:
		if lead, err = find(backendWords...); err == nil {
			var rev store.Employee
			if rev, err = find(reviewWords...); err == nil {
				extra = append(extra, rev)
				content = fmt.Sprintf("@%s finish the login component, then hand off to @%s for review", lead.Name, rev.Name)
			}
		}
	case executor.ScenarioConcurrent:
		if lead, err = find(backendWords...); err == nil {
			var des store.Employee
			if des, err = find(designWords...); err == nil {
				extra = append(extra, des)
				content = fmt.Sprintf("@%s and @%s, work in parallel: %s on the settings API, %s on the settings screen", lead.Name, des.Name, lead.Name, des.Name)
				prompts[lead.ID] = "build the backend API for the settings page"
				prompts[des.ID] = "design the frontend settings screen"
			}
		}
	case executor.ScenarioBlocked:
		lead, err = find(backendWords...)
		content = fmt.Sprintf("@%s build the session handling, and ask me if anything is unclear (blocker)", lead.Name)
	case executor.ScenarioFailure:
		lead, err = find(backendWords...)
		content = fmt.Sprintf("@%s build the session expiry logic (simulate failure)", lead.Name)
	case executor.ScenarioContext:
		if lead, err = find(backendWords...); err == nil {
			var other store.Employee
			if other, err = find(reviewWords...); err != nil {
				other, err = find(designWords...)
			}
			if err == nil {
				extra = append(extra, other)
				content = fmt.Sprintf("@%s decide how we hash passwords and publish the decision for the team", lead.Name)
			}
		}
	default:
		return TurnResult{}, apperr.Invalid("Unknown scenario " + req.Scenario)
	}
	if err != nil {
		return TurnResult{}, err
	}
	need := append([]store.Employee{lead}, extra...)
	var added []string
	have := map[string]bool{}
	for _, p := range parts {
		have[p.ID] = true
	}
	for _, e := range need {
		if !have[e.ID] {
			added = append(added, e.Name)
		}
	}
	if len(added) > 0 {
		err = r.bus.Tx(ctx, func(tx *events.Tx) error {
			for _, e := range need {
				if !have[e.ID] {
					if err := tx.Q.AddConversationParticipant(ctx, store.AddConversationParticipantParams{ConversationID: conv.ID, EmployeeID: e.ID}); err != nil {
						return err
					}
				}
			}
			msg, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: conv.WorkspaceID, ConversationID: conv.ID,
				AuthorType: "system", Kind: "system", Content: "Added " + strings.Join(added, ", ") + " to the conversation for this scenario.", Status: "complete", Metadata: jsonx.JSON("{}")})
			if err != nil {
				return err
			}
			if _, err := tx.Emit(events.New{WorkspaceID: conv.WorkspaceID, Type: events.MessageCreated, ProjectID: conv.ProjectID, ConversationID: conv.ID, Payload: msg}); err != nil {
				return err
			}
			_, err = tx.Emit(events.New{WorkspaceID: conv.WorkspaceID, Type: events.ConversationUpd, ProjectID: conv.ProjectID, ConversationID: conv.ID, Payload: conv})
			return err
		})
		if err != nil {
			return TurnResult{}, err
		}
	}
	targets := []string{lead.ID}
	if req.Scenario == executor.ScenarioConcurrent {
		targets = append(targets, extra[0].ID)
	}
	return r.StartTurn(ctx, TurnRequest{WorkspaceID: req.WorkspaceID, ConversationID: req.ConversationID, UserID: req.UserID, Content: content,
		Mentions: targets, Scenario: req.Scenario, Prompts: prompts})
}
