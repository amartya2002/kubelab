package agent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"

	"github.com/psylog/relay/internal/db"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// Actor says who an API call is made on behalf of.
type Actor struct {
	EmployeeID  string
	ExecutionID string
}

// Caller performs a request against Relay's own API as the workspace owner, on behalf of an employee.
// The API enforces the same validation as for a person using the app.
type Caller interface {
	Call(ctx context.Context, workspaceID string, actor Actor, method, path string, body any) (status int, out []byte, err error)
}

// Service checks employees' requested actions against the policy and carries out the allowed ones.
type Service struct {
	DB     *db.DB
	Caller Caller
	Log    *slog.Logger
}

// New returns a Service.
func New(d *db.DB, c Caller, log *slog.Logger) *Service {
	if log == nil {
		log = slog.Default()
	}
	return &Service{DB: d, Caller: c, Log: log}
}

func policyKey(workspaceID string) string { return "agent-policy:" + workspaceID }

// AssistantName is the name of the employee the Assistant grant applies to.
const AssistantName = "Relay Assistant"

// Policy loads the workspace's policy (the default one if it was never saved) with the Relay Assistant resolved.
func (s *Service) Policy(ctx context.Context, workspaceID string) Policy {
	p := Default()
	if row, err := s.DB.R.GetSetting(ctx, policyKey(workspaceID)); err == nil {
		_ = json.Unmarshal(row.Value, &p)
	}
	p.AssistantID = s.assistantID(ctx, workspaceID)
	return p.Normalize()
}

// assistantID finds the workspace's Relay Assistant: the oldest active employee with that name. Empty when there is none,
// in which case nobody holds the Assistant grant.
func (s *Service) assistantID(ctx context.Context, workspaceID string) string {
	rows, err := s.DB.R.ListEmployees(ctx, store.ListEmployeesParams{WorkspaceID: workspaceID, Q: AssistantName})
	if err != nil {
		return ""
	}
	id, created := "", ""
	for _, e := range rows {
		if e.Name == AssistantName && (id == "" || e.CreatedAt < created) {
			id, created = e.ID, e.CreatedAt
		}
	}
	return id
}

// SavePolicy stores the policy. The assistant is always the server's choice, and grants for people who are not
// employees of this workspace are dropped, so a saved policy can only ever refer to real employees here.
func (s *Service) SavePolicy(ctx context.Context, workspaceID string, p Policy) (Policy, error) {
	p.AssistantID = s.assistantID(ctx, workspaceID)
	rows, err := s.DB.R.ListEmployees(ctx, store.ListEmployeesParams{WorkspaceID: workspaceID, IncludeArchived: 1})
	if err != nil {
		return p, err
	}
	here := make(map[string]bool, len(rows))
	for _, e := range rows {
		here[e.ID] = true
	}
	for id := range p.Employees {
		if !here[id] {
			delete(p.Employees, id)
		}
	}
	p = p.Normalize()
	stored := p
	stored.AssistantID = "" // derived on every load, never stored
	return p, s.DB.W.UpsertSetting(ctx, store.UpsertSettingParams{Key: policyKey(workspaceID), Value: jsonx.Of(stored)})
}

// Run is one reply's worth of requested actions.
type Run struct {
	WorkspaceID    string
	ExecutionID    string
	EmployeeID     string
	EmployeeName   string
	ConversationID string
	ProjectID      string
	Calls          []Call
}

// Result is what happened to one requested action.
type Result struct {
	Action  string `json:"action"`
	Status  string `json:"status"` // done | blocked | failed
	Message string `json:"message"`
}

// Execute performs the allowed actions of a run, in order, and records each outcome.
func (s *Service) Execute(ctx context.Context, run Run) []Result {
	pol := s.Policy(ctx, run.WorkspaceID)
	st := &runState{Service: s, run: run, pol: pol, actor: Actor{EmployeeID: run.EmployeeID, ExecutionID: run.ExecutionID}}
	st.depth = s.depth(ctx, run.WorkspaceID, run.ExecutionID)
	var out []Result
	for i, c := range run.Calls {
		r := st.one(ctx, i, c)
		out = append(out, r)
		args := c.Args
		if args == nil {
			args = map[string]any{}
		}
		if _, err := s.DB.W.CreateAgentAction(ctx, store.CreateAgentActionParams{ID: ids.New(ids.Agent), WorkspaceID: run.WorkspaceID, EmployeeID: run.EmployeeID,
			ExecutionID: run.ExecutionID, ConversationID: run.ConversationID, Action: firstNonEmpty(c.Name, "unknown"), Args: jsonx.Of(args), Status: r.Status, Message: r.Message}); err != nil {
			s.Log.Warn("record agent action", "err", err)
		}
	}
	return out
}

// depth counts how many employee-started runs lie above this one (0 for a run the user started).
func (s *Service) depth(ctx context.Context, workspaceID, executionID string) int {
	n := 0
	for id := executionID; id != "" && n < 20; {
		e, err := s.DB.R.GetExecution(ctx, store.GetExecutionParams{WorkspaceID: workspaceID, ID: id})
		if err != nil || e.ParentExecutionID == nil {
			break
		}
		id = *e.ParentExecutionID
		n++
	}
	return n
}

type runState struct {
	*Service
	run      Run
	pol      Policy
	actor    Actor
	depth    int
	messages int
	created  int
}

func (st *runState) one(ctx context.Context, index int, c Call) Result {
	res := func(status, format string, a ...any) Result {
		return Result{Action: firstNonEmpty(c.Name, "unknown"), Status: status, Message: fmt.Sprintf(format, a...)}
	}
	if c.Err != "" {
		return res("failed", "%s", c.Err)
	}
	def, ok := defFor(c.Name)
	if !ok {
		return res("failed", "“%s” is not an action Relay knows.", c.Name)
	}
	switch {
	case !st.pol.Allowed(st.run.EmployeeID, def.Capability):
		return res("blocked", "%s is not allowed to do this (%s is off for them in Settings → Agent permissions).", st.run.EmployeeName, capLabel(def.Capability))
	case index >= st.pol.MaxActionsPerRun:
		return res("blocked", "Over the limit of %d actions per reply.", st.pol.MaxActionsPerRun)
	}
	msg, err := st.perform(ctx, c)
	var b *blockedError
	switch {
	case errors.As(err, &b):
		return res("blocked", "%s", b.msg)
	case err != nil:
		return res("failed", "%s", err.Error())
	}
	return res("done", "%s", msg)
}

func capLabel(id string) string {
	for _, c := range Catalog {
		if c.ID == id {
			return strings.ToLower(c.Label)
		}
	}
	return id
}

// blockedError is a refusal by a limit or rule rather than a failure.
type blockedError struct{ msg string }

func (e *blockedError) Error() string { return e.msg }

func blocked(format string, a ...any) error { return &blockedError{fmt.Sprintf(format, a...)} }

func firstNonEmpty(v ...string) string {
	for _, s := range v {
		if s != "" {
			return s
		}
	}
	return ""
}

// api calls Relay's own API and decodes a JSON answer into out (when not nil). Errors carry the API's message.
func (st *runState) api(ctx context.Context, method, path string, body, out any) error {
	status, raw, err := st.Caller.Call(ctx, st.run.WorkspaceID, st.actor, method, path, body)
	if err != nil {
		return err
	}
	if status >= 400 {
		var e struct {
			Error struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		if json.Unmarshal(raw, &e) == nil && e.Error.Message != "" {
			return errors.New(e.Error.Message)
		}
		return fmt.Errorf("Relay answered %d %s", status, http.StatusText(status))
	}
	if out != nil && len(raw) > 0 {
		return json.Unmarshal(raw, out)
	}
	return nil
}

// Recent lists the latest recorded actions of a workspace, newest first.
func (s *Service) Recent(ctx context.Context, workspaceID string, limit int64) ([]store.AgentAction, error) {
	return s.DB.R.ListAgentActions(ctx, store.ListAgentActionsParams{WorkspaceID: workspaceID, Lim: limit})
}
