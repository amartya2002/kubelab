// Package orchestrator turns executor events into persisted domain state and live events.
// It owns execution lifecycles, blockers, handoffs and employee/task status, and is the only
// place that knows how an Executor's output maps onto Relay's data model.
package orchestrator

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/psylog/relay/internal/agent"
	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/ctxengine"
	"github.com/psylog/relay/internal/db"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// Runner starts, tracks, cancels and retries executions.
type Runner struct {
	db  *db.DB
	bus *events.Bus
	reg executor.Registry
	log *slog.Logger

	baseCtx   context.Context
	cancelAll context.CancelFunc
	wg        sync.WaitGroup

	agent *agent.Service // lets employees act in Relay; nil disables it

	mu      sync.Mutex
	running map[string]context.CancelFunc // execution ID -> cancel
	waiting map[string]chan string        // blocker ID -> answer
}

// SetAgent enables employee actions (see package agent).
func (r *Runner) SetAgent(a *agent.Service) { r.agent = a }

func (r *Runner) sessionMode(ctx context.Context) string {
	row, err := r.db.R.GetSetting(ctx, "app")
	if err != nil {
		return "persistent"
	}
	var v struct {
		SessionMode string `json:"sessionMode"`
	}
	if json.Unmarshal(row.Value, &v) != nil || v.SessionMode == "" {
		return "persistent"
	}
	if v.SessionMode == "resume" {
		return "resume"
	}
	return "persistent"
}

func (r *Runner) CloseProviderSession(ctx context.Context, workspaceID, sessionID string) error {
	sess, err := r.db.W.GetProviderSession(ctx, sessionID)
	if err != nil || sess.WorkspaceID != workspaceID {
		return apperr.NotFound("AI session")
	}
	if closer, ok := r.reg[sess.Provider].(executor.SessionCloser); ok {
		if err := closer.CloseSession(ctx, sessionID); err != nil {
			return err
		}
	}
	return r.db.W.EndProviderSession(ctx, sessionID)
}

// CloseConversationSessions ends every provider session in a conversation.
// Runtimes are stopped first so delete/sweep never orphans live processes.
// Sessions with active executions are skipped; callers already block those.
func (r *Runner) CloseConversationSessions(ctx context.Context, workspaceID, conversationID string) {
	sessions, err := r.db.R.ListConversationSessions(ctx, conversationID)
	if err != nil {
		return
	}
	for _, s := range sessions {
		if s.WorkspaceID != workspaceID || s.Status != "active" {
			continue
		}
		_ = r.CloseProviderSession(ctx, workspaceID, s.ID)
	}
}

// New creates a Runner. Call Recover once at startup and Shutdown when stopping.
func New(d *db.DB, bus *events.Bus, reg executor.Registry, log *slog.Logger) *Runner {
	ctx, cancel := context.WithCancel(context.Background())
	return &Runner{db: d, bus: bus, reg: reg, log: log, baseCtx: ctx, cancelAll: cancel,
		running: map[string]context.CancelFunc{}, waiting: map[string]chan string{}}
}

func ptr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func str(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// ActiveCount is the number of executions currently running in this process.
func (r *Runner) ActiveCount() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return len(r.running)
}

// Recover reconciles state left behind by a previous process: nothing can still be running.
func (r *Runner) Recover(ctx context.Context) error {
	return r.db.Tx(ctx, func(q *store.Queries) error {
		for _, f := range []func(context.Context) error{q.InterruptStaleExecutions, q.CancelOpenBlockers, q.StreamingMessagesToFailed, q.FailInterruptedTasks, q.ResetEmployeeStatuses} {
			if err := f(ctx); err != nil {
				return err
			}
		}
		return nil
	})
}

// Shutdown cancels every execution and waits (up to ctx) for them to record their outcome.
func (r *Runner) Shutdown(ctx context.Context) {
	r.cancelAll()
	done := make(chan struct{})
	go func() { r.wg.Wait(); close(done) }()
	select {
	case <-done:
	case <-ctx.Done():
		r.log.Warn("shutdown timed out waiting for executions")
	}
}

// TurnRequest is a user message that should be answered by one or more employees.
type TurnRequest struct {
	WorkspaceID    string
	ConversationID string
	UserID         string
	Content        string
	Mentions       []string          // employee IDs
	Scenario       string            // optional mock scenario hint
	Prompts        map[string]string // optional per-employee prompt override
	// AuthorEmployeeID is set when an employee (not a person) sent the message; ParentExecutionID is the run that sent it.
	AuthorEmployeeID  string
	ParentExecutionID string
}

// TurnResult is what a turn created.
type TurnResult struct {
	Message    store.Message     `json:"message"`
	Executions []store.Execution `json:"executions"`
}

var inlineImage = regexp.MustCompile(`!\[([^\]]*)\]\(data:image\/(?:png|jpeg|gif|webp);base64,[^)]+\)`)

func executionPrompt(content string) string {
	return inlineImage.ReplaceAllString(content, "[Image attachment: $1]")
}

// StartTurn stores the user's message and starts an execution per addressed employee.
// Slash commands that need no LLM turn (conversation management, read-only
// lookups, artifact drafts) are handled locally instead.
func (r *Runner) StartTurn(ctx context.Context, req TurnRequest) (TurnResult, error) {
	if cmd, _, isSlash := executor.ParseSlash(req.Content); isSlash && !executor.KnownSlash(cmd) {
		return TurnResult{}, apperr.Invalid("Unknown command " + cmd + ". " + executor.SlashHelp())
	}
	if _, _, isSlash := executor.ParseSlash(req.Content); isSlash {
		if res, handled, err := r.HandleCommand(ctx, req); handled {
			return res, err
		}
	}
	conv, err := r.db.R.GetConversation(ctx, store.GetConversationParams{WorkspaceID: req.WorkspaceID, ID: req.ConversationID})
	if err != nil {
		return TurnResult{}, apperr.NotFound("Conversation")
	}
	if conv.ArchivedAt != nil {
		return TurnResult{}, apperr.Conflict("This conversation is archived.")
	}
	parts, err := r.db.R.ListConversationParticipants(ctx, conv.ID)
	if err != nil {
		return TurnResult{}, err
	}
	if len(parts) == 0 {
		return TurnResult{}, apperr.Invalid("Add at least one employee to this conversation before sending a message.")
	}
	targets := pickTargets(parts, req.Content, req.Mentions)
	// Several clients may watch one conversation: never start a second run for someone who is still busy here.
	if active, err := r.db.R.ListActiveExecutions(ctx, conv.WorkspaceID); err == nil {
		for _, a := range active {
			for _, t := range targets {
				if a.ConversationID == conv.ID && a.EmployeeID == t.ID && a.Purpose == "turn" && a.ParentExecutionID == nil {
					return TurnResult{}, apperr.Conflict(t.Name + " is still working on a previous message in this conversation.")
				}
			}
		}
	}
	for _, t := range targets {
		if t.Status == "offline" {
			return TurnResult{}, apperr.Conflict(t.Name + " is offline. Set them back to available in their profile first.")
		}
	}
	var res TurnResult
	err = r.bus.Tx(ctx, func(tx *events.Tx) error {
		meta := map[string]any{"mentions": employeeIDs(targets)}
		authorType, authorID, byline := "user", req.UserID, ""
		if req.AuthorEmployeeID != "" {
			authorType, authorID = "employee", req.AuthorEmployeeID
			for _, p := range parts {
				if p.ID == req.AuthorEmployeeID {
					byline = fmt.Sprintf("[Message from %s, %s]\n", p.Name, p.Role)
				}
			}
			if byline == "" {
				byline = "[Message from a colleague]\n"
			}
		}
		msg, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: conv.WorkspaceID, ConversationID: conv.ID,
			AuthorType: authorType, AuthorID: authorID, Kind: "text", Content: req.Content, Status: "complete", Metadata: jsonx.Of(meta)})
		if err != nil {
			return err
		}
		res.Message = msg
		if _, err := tx.Emit(events.New{WorkspaceID: conv.WorkspaceID, Type: events.MessageCreated, ProjectID: conv.ProjectID, ConversationID: conv.ID,
			ActorType: "user", ActorID: req.UserID, Payload: msg}); err != nil {
			return err
		}
		if err := tx.Q.TouchConversation(ctx, conv.ID); err != nil {
			return err
		}
		for _, emp := range targets {
			prompt := byline + executionPrompt(req.Content)
			if p, ok := req.Prompts[emp.ID]; ok {
				prompt = p
			}
			createdBy := "user:" + req.UserID
			if req.AuthorEmployeeID != "" {
				createdBy = "employee:" + req.AuthorEmployeeID
			}
			spec := execSpec{Conv: conv, Emp: emp, Prompt: prompt, Scenario: req.Scenario, Attempt: 1, Source: "execution", CreatedBy: createdBy, Parent: req.ParentExecutionID}
			exec, err := r.createExecutionTx(ctx, tx, spec)
			if err != nil {
				return err
			}
			res.Executions = append(res.Executions, exec)
		}
		return nil
	})
	if err != nil {
		return TurnResult{}, err
	}
	for _, e := range res.Executions {
		r.launch(e.ID)
	}
	return res, nil
}

func employeeIDs(emps []store.Employee) []string {
	out := make([]string, 0, len(emps))
	for _, e := range emps {
		out = append(out, e.ID)
	}
	return out
}

// pickTargets resolves who a message is for: explicit mentions, then @Name in the text, else the first participant.
func pickTargets(parts []store.Employee, content string, mentions []string) []store.Employee {
	var out []store.Employee
	seen := map[string]bool{}
	add := func(e store.Employee) {
		if !seen[e.ID] {
			seen[e.ID] = true
			out = append(out, e)
		}
	}
	for _, id := range mentions {
		for _, p := range parts {
			if p.ID == id {
				add(p)
			}
		}
	}
	if len(out) > 0 { // explicit mentions are authoritative; text @names are only a fallback
		return out
	}
	for _, p := range parts {
		if mentionInText(content, p.Name) {
			add(p)
		}
	}
	if len(out) == 0 && len(parts) > 0 {
		add(parts[0])
	}
	return out
}

// mentionInText matches @Name with word boundaries so @Sam never matches @Samson.
// It is case-insensitive and tolerates trailing punctuation.
func mentionInText(content, name string) bool {
	name = strings.TrimSpace(name)
	if name == "" {
		return false
	}
	lower, want := strings.ToLower(content), strings.ToLower("@"+name)
	idx := strings.Index(lower, want)
	for idx >= 0 {
		after := idx + len(want)
		if after >= len(lower) {
			return true
		}
		c := lower[after]
		if c == ' ' || c == '\n' || c == '\t' || c == ',' || c == '.' || c == '!' || c == '?' || c == ':' || c == ';' || c == ')' || c == ']' {
			return true
		}
		idx = strings.Index(lower[after:], want)
		if idx >= 0 {
			idx += after
		}
	}
	return false
}

type execSpec struct {
	Conv      store.Conversation
	Emp       store.Employee
	Prompt    string
	Scenario  string
	Attempt   int64
	Source    string // task source
	CreatedBy string
	TaskID    string // reuse an existing task
	Parent    string // parent execution
	RetryOf   string
	TaskTitle string
	TaskDesc  string
	Purpose   string // "turn" (default) or "artifact"
}

func taskTitle(prompt string) string {
	t := strings.TrimSpace(strings.Join(strings.Fields(prompt), " "))
	if len(t) > 90 {
		t = t[:87] + "..."
	}
	if t == "" {
		t = "Untitled task"
	}
	return t
}

// effectiveConfig resolves provider, model and effort. A conversation's own choice wins over the
// project's default, which wins over the built-in default (the mock provider). Employees do not
// choose a provider: they are company identities that work with whatever the conversation uses.
func effectiveConfig(conv store.Conversation, project *store.Project, ws store.Workspace) (provider, model, effort string) {
	provider, model, effort = "mock", "", "" // empty effort = the CLI's own default, as when run directly
	var d struct{ Provider, Model, Effort string }
	var raw map[string]any
	if json.Unmarshal(ws.Settings, &raw) == nil {
		d.Provider, _ = raw["defaultProvider"].(string)
		d.Model, _ = raw["defaultModel"].(string)
		d.Effort, _ = raw["defaultEffort"].(string)
	}
	if d.Provider != "" {
		provider, model = d.Provider, d.Model
	}
	if d.Effort != "" {
		effort = d.Effort
	}
	if project != nil && project.Provider != "" {
		if project.Provider != provider {
			model = ""
		}
		provider = project.Provider
		if project.Model != "" {
			model = project.Model
		}
	}
	if project != nil && project.Effort != "" {
		effort = project.Effort
	}
	if conv.Provider != "" {
		if conv.Provider != provider {
			model = ""
		}
		provider = conv.Provider
		if conv.Model != "" {
			model = conv.Model
		}
	} else if conv.Model != "" {
		model = conv.Model
	}
	if conv.Effort != "" {
		effort = conv.Effort
	}
	if model == "" {
		if p, ok := executor.FindProvider(provider); ok && len(p.Models) > 0 {
			model = p.Models[0].ID
		}
	}
	return
}

func (r *Runner) createExecutionTx(ctx context.Context, tx *events.Tx, s execSpec) (store.Execution, error) {
	taskID := s.TaskID
	var project *store.Project
	if s.Conv.ProjectID != "" {
		if pr, err := tx.Q.GetProject(ctx, store.GetProjectParams{WorkspaceID: s.Conv.WorkspaceID, ID: s.Conv.ProjectID}); err == nil {
			project = &pr
		}
	}
	if taskID == "" && project != nil && s.Purpose != "artifact" { // tasks belong to projects; general chats and drafts have none
		title, desc := s.TaskTitle, s.TaskDesc
		if title == "" {
			title = taskTitle(s.Prompt)
		}
		t, err := tx.Q.CreateTask(ctx, store.CreateTaskParams{ID: ids.New(ids.Task), WorkspaceID: s.Conv.WorkspaceID, ProjectID: s.Conv.ProjectID,
			ConversationID: ptr(s.Conv.ID), Title: title, Description: desc, Status: "in_progress", Priority: "medium", AssigneeID: ptr(s.Emp.ID),
			Source: s.Source, CreatedBy: s.CreatedBy})
		if err != nil {
			return store.Execution{}, err
		}
		taskID = t.ID
		if _, err := tx.Emit(events.New{WorkspaceID: t.WorkspaceID, Type: events.TaskCreated, ProjectID: t.ProjectID, ConversationID: s.Conv.ID, EmployeeID: s.Emp.ID,
			TaskID: t.ID, ActorType: "employee", ActorID: s.Emp.ID, Activity: true, Summary: fmt.Sprintf("Task created for %s: %s", s.Emp.Name, t.Title), Payload: t}); err != nil {
			return store.Execution{}, err
		}
	} else if s.RetryOf != "" {
		if _, err := r.setTaskStatusTx(ctx, tx, s.Conv.WorkspaceID, taskID, "in_progress", ""); err != nil {
			return store.Execution{}, err
		}
	}
	wsRow, _ := tx.Q.GetWorkspace(ctx, s.Conv.WorkspaceID)
	provider, model, effort := effectiveConfig(s.Conv, project, wsRow)
	// Each provider keeps its own session: switching providers starts a fresh one and never reuses another's identity.
	sess, err := tx.Q.FindProviderSession(ctx, store.FindProviderSessionParams{ConversationID: s.Conv.ID, EmployeeID: s.Emp.ID, Provider: provider})
	if err != nil {
		sess, err = tx.Q.CreateProviderSession(ctx, store.CreateProviderSessionParams{ID: ids.New(ids.ProviderSess), WorkspaceID: s.Conv.WorkspaceID, ConversationID: s.Conv.ID, EmployeeID: s.Emp.ID, Provider: provider})
		if err != nil {
			return store.Execution{}, err
		}
	}
	if err := tx.Q.TouchProviderSession(ctx, sess.ID); err != nil {
		return store.Execution{}, err
	}
	purpose := s.Purpose
	if purpose == "" {
		purpose = "turn"
	}
	exec, err := tx.Q.CreateExecution(ctx, store.CreateExecutionParams{ID: ids.New(ids.Execution), WorkspaceID: s.Conv.WorkspaceID, ProjectID: s.Conv.ProjectID,
		ConversationID: s.Conv.ID, EmployeeID: s.Emp.ID, TaskID: ptr(taskID), ParentExecutionID: ptr(s.Parent), RetryOf: ptr(s.RetryOf),
		ProviderSessionID: sess.ID, Purpose: purpose, Provider: provider, Model: model, Effort: effort, Scenario: s.Scenario, Prompt: s.Prompt, Attempt: s.Attempt})
	if err != nil {
		return store.Execution{}, err
	}
	if err := r.refreshEmployeeTx(ctx, tx, s.Emp.WorkspaceID, s.Emp.ID); err != nil {
		return store.Execution{}, err
	}
	return exec, nil
}

// refreshEmployeeTx recomputes an employee's work status from their active executions.
func (r *Runner) refreshEmployeeTx(ctx context.Context, tx *events.Tx, workspaceID, employeeID string) error {
	emp, err := tx.Q.GetEmployee(ctx, store.GetEmployeeParams{WorkspaceID: workspaceID, ID: employeeID})
	if err != nil {
		return err
	}
	active, err := tx.Q.ListActiveEmployeeExecutions(ctx, employeeID)
	if err != nil {
		return err
	}
	status, task := "idle", ""
	if len(active) == 0 {
		switch {
		case emp.Status == "offline":
			return nil // availability is set by people, not by executions
		default:
			if last, err := tx.Q.LastEmployeeExecutionStatus(ctx, employeeID); err == nil && last == "failed" {
				status = "failed"
			}
		}
	}
	for _, e := range active {
		if e.Status == "blocked" && status == "idle" {
			status, task = "blocked", str(e.TaskID)
		}
	}
	for _, e := range active {
		if e.Status != "blocked" {
			status, task = "working", str(e.TaskID)
			break
		}
	}
	if status == emp.Status && task == str(emp.CurrentTaskID) {
		return nil
	}
	updated, err := tx.Q.SetEmployeeStatus(ctx, store.SetEmployeeStatusParams{Status: status, CurrentTaskID: ptr(task), ID: employeeID})
	if err != nil {
		return err
	}
	_, err = tx.Emit(events.New{WorkspaceID: workspaceID, Type: events.EmployeeStatus, EmployeeID: employeeID, TaskID: task,
		Summary: fmt.Sprintf("%s is now %s", emp.Name, status), Payload: updated})
	return err
}

func (r *Runner) setTaskStatusTx(ctx context.Context, tx *events.Tx, workspaceID, taskID, status, blocker string) (store.Task, error) {
	t, err := tx.Q.GetTask(ctx, store.GetTaskParams{WorkspaceID: workspaceID, ID: taskID})
	if err != nil {
		return store.Task{}, err
	}
	var completed *string
	if status == "done" {
		completed = ptr(ids.Now())
	}
	updated, err := tx.Q.UpdateTask(ctx, store.UpdateTaskParams{Title: t.Title, Description: t.Description, Status: status, Priority: t.Priority,
		AssigneeID: t.AssigneeID, Blocker: blocker, DueDate: t.DueDate, CompletedAt: completed, WorkspaceID: workspaceID, ID: taskID})
	if err != nil {
		return store.Task{}, err
	}
	_, err = tx.Emit(events.New{WorkspaceID: workspaceID, Type: events.TaskUpdated, ProjectID: t.ProjectID, ConversationID: str(t.ConversationID),
		EmployeeID: str(t.AssigneeID), TaskID: t.ID, Activity: true, Summary: fmt.Sprintf("Task %q is now %s", t.Title, strings.ReplaceAll(status, "_", " ")), Payload: updated})
	return updated, err
}

func (r *Runner) launch(execID string) {
	r.wg.Add(1)
	go func() {
		defer r.wg.Done()
		r.execute(r.baseCtx, execID)
	}()
}

type outcome struct {
	Result   executor.ExecutionResult
	Findings []executor.Finding
	Err      error
}

// execute runs one execution to its terminal state and records the outcome.
func (r *Runner) execute(parent context.Context, execID string) outcome {
	ctx, cancel := context.WithCancel(parent)
	r.mu.Lock()
	r.running[execID] = cancel
	r.mu.Unlock()
	defer func() {
		cancel()
		r.mu.Lock()
		delete(r.running, execID)
		r.mu.Unlock()
	}()
	wctx := context.WithoutCancel(ctx) // outcome writes must survive cancellation

	exec, err := r.db.W.GetExecutionByID(wctx, execID)
	if err != nil {
		r.log.Error("execution vanished", "id", execID, "err", err)
		return outcome{Err: err}
	}
	e, err := r.buildEnv(wctx, exec)
	if err != nil {
		r.fail(wctx, exec, err)
		return outcome{Err: err}
	}
	if err := r.bus.Tx(wctx, func(tx *events.Tx) error {
		row, err := tx.Q.SetExecutionStatus(wctx, store.SetExecutionStatusParams{Status: "running", ID: execID})
		if err != nil {
			return err
		}
		if err := r.refreshEmployeeTx(wctx, tx, exec.WorkspaceID, exec.EmployeeID); err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: exec.WorkspaceID, Type: events.ExecutionStarted, ProjectID: exec.ProjectID, ConversationID: exec.ConversationID,
			EmployeeID: exec.EmployeeID, TaskID: str(exec.TaskID), ExecutionID: execID, ActorType: "employee", ActorID: exec.EmployeeID, Activity: true,
			Summary: fmt.Sprintf("%s started working", e.emp.Name), Payload: row})
		return err
	}); err != nil {
		r.log.Error("start execution", "id", execID, "err", err)
		return outcome{Err: err}
	}

	ex, ok := r.reg[exec.Provider]
	var res executor.ExecutionResult
	if !ok {
		err = &executor.ExecutionError{Reason: fmt.Sprintf("Unknown provider %q. Pick a configured provider for this employee.", exec.Provider)}
	} else {
		res, err = ex.Start(ctx, e.request(), e)
	}
	e.closeStreams(wctx, err != nil)
	switch {
	case err == nil:
		r.complete(wctx, exec, e, res)
		r.runAgentActions(wctx, exec, e)
	case ctx.Err() != nil && errors.Is(err, context.Canceled):
		r.cancelled(wctx, exec)
	default:
		r.fail(wctx, exec, err)
	}
	return outcome{Result: res, Findings: e.findings, Err: err}
}

func (r *Runner) complete(ctx context.Context, exec store.Execution, e *env, res executor.ExecutionResult) {
	err := r.bus.Tx(ctx, func(tx *events.Tx) error {
		if res.ExternalID != "" {
			if err := tx.Q.SetProviderSessionExternalID(ctx, store.SetProviderSessionExternalIDParams{ExternalID: res.ExternalID, ID: exec.ProviderSessionID}); err != nil {
				return err
			}
		}
		if res.ContextHash != "" {
			if err := tx.Q.SetProviderSessionContextHash(ctx, store.SetProviderSessionContextHashParams{ContextHash: res.ContextHash, ID: exec.ProviderSessionID}); err != nil {
				return err
			}
		}
		if err := tx.Q.SetExecutionTokens(ctx, store.SetExecutionTokensParams{InputTokens: int64(res.InputTokens), OutputTokens: int64(res.OutputTokens), ID: exec.ID}); err != nil {
			return err
		}
		row, err := tx.Q.SetExecutionStatus(ctx, store.SetExecutionStatusParams{Status: "completed", Summary: res.Summary, ID: exec.ID})
		if err != nil {
			return err
		}
		if exec.TaskID != nil {
			if _, err := r.setTaskStatusTx(ctx, tx, exec.WorkspaceID, *exec.TaskID, "done", ""); err != nil {
				return err
			}
		}
		if _, err := tx.Q.CreateUsageEvent(ctx, store.CreateUsageEventParams{ID: ids.New(ids.Usage), WorkspaceID: exec.WorkspaceID, EmployeeID: exec.EmployeeID,
			ProjectID: exec.ProjectID, ExecutionID: exec.ID, Provider: exec.Provider, Model: exec.Model, InputTokens: int64(res.InputTokens),
			OutputTokens: int64(res.OutputTokens), CostMicros: executor.CostMicros(exec.Provider, exec.Model, res.InputTokens, res.CachedInputTokens, res.OutputTokens),
			Simulated: exec.Provider == "mock", CreatedAt: ids.Now()}); err != nil {
			return err
		}
		if err := tx.Q.TouchConversation(ctx, exec.ConversationID); err != nil {
			return err
		}
		if err := r.refreshEmployeeTx(ctx, tx, exec.WorkspaceID, exec.EmployeeID); err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: exec.WorkspaceID, Type: events.ExecutionDone, ProjectID: exec.ProjectID, ConversationID: exec.ConversationID,
			EmployeeID: exec.EmployeeID, TaskID: str(exec.TaskID), ExecutionID: exec.ID, ActorType: "employee", ActorID: exec.EmployeeID, Activity: true,
			Summary: fmt.Sprintf("%s completed: %s", e.emp.Name, res.Summary), Payload: row})
		return err
	})
	if err != nil {
		r.log.Error("record completion", "id", exec.ID, "err", err)
	}
}

func (r *Runner) fail(ctx context.Context, exec store.Execution, cause error) {
	reason := cause.Error()
	retryable := true
	var ee *executor.ExecutionError
	if errors.As(cause, &ee) {
		reason = ee.Reason
		retryable = ee.Retryable
	}
	if isStaleSessionError(reason) {
		// Resume pointed at a dead provider session. Clear it so the next turn starts fresh.
		_ = r.db.W.SetProviderSessionExternalID(ctx, store.SetProviderSessionExternalIDParams{ExternalID: "", ID: exec.ProviderSessionID})
		reason += " The stale session was cleared; retry to start a fresh one."
	}
	err := r.bus.Tx(ctx, func(tx *events.Tx) error {
		row, err := tx.Q.SetExecutionStatus(ctx, store.SetExecutionStatusParams{Status: "failed", Error: reason, ID: exec.ID})
		if err != nil {
			return err
		}
		emp, err := tx.Q.GetEmployee(ctx, store.GetEmployeeParams{WorkspaceID: exec.WorkspaceID, ID: exec.EmployeeID})
		if err != nil {
			return err
		}
		if exec.Purpose != "artifact" { // a failed draft is shown in the draft view, not in the conversation
			msg, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: exec.WorkspaceID, ConversationID: exec.ConversationID,
				AuthorType: "employee", AuthorID: exec.EmployeeID, Kind: "error", Content: reason, Status: "failed", ExecutionID: ptr(exec.ID),
				Metadata: jsonx.Of(map[string]any{"executionId": exec.ID, "retryable": retryable && exec.ParentExecutionID == nil, "attempt": exec.Attempt})})
			if err != nil {
				return err
			}
			if _, err := tx.Emit(events.New{WorkspaceID: exec.WorkspaceID, Type: events.MessageCreated, ProjectID: exec.ProjectID, ConversationID: exec.ConversationID,
				EmployeeID: exec.EmployeeID, ExecutionID: exec.ID, Payload: msg}); err != nil {
				return err
			}
		}
		if exec.TaskID != nil {
			if _, err := r.setTaskStatusTx(ctx, tx, exec.WorkspaceID, *exec.TaskID, "failed", reason); err != nil {
				return err
			}
		}
		if err := r.refreshEmployeeTx(ctx, tx, exec.WorkspaceID, exec.EmployeeID); err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: exec.WorkspaceID, Type: events.ExecutionFailed, ProjectID: exec.ProjectID, ConversationID: exec.ConversationID,
			EmployeeID: exec.EmployeeID, TaskID: str(exec.TaskID), ExecutionID: exec.ID, ActorType: "employee", ActorID: exec.EmployeeID, Activity: true,
			Summary: fmt.Sprintf("%s's execution failed: %s", emp.Name, reason), Payload: row})
		return err
	})
	if err != nil {
		r.log.Error("record failure", "id", exec.ID, "err", err)
	}
}

func (r *Runner) cancelled(ctx context.Context, exec store.Execution) {
	err := r.bus.Tx(ctx, func(tx *events.Tx) error {
		row, err := tx.Q.SetExecutionStatus(ctx, store.SetExecutionStatusParams{Status: "cancelled", Error: "Cancelled", ID: exec.ID})
		if err != nil {
			return err
		}
		if exec.TaskID != nil {
			if _, err := r.setTaskStatusTx(ctx, tx, exec.WorkspaceID, *exec.TaskID, "cancelled", ""); err != nil {
				return err
			}
		}
		if err := r.refreshEmployeeTx(ctx, tx, exec.WorkspaceID, exec.EmployeeID); err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: exec.WorkspaceID, Type: events.ExecutionCanceled, ProjectID: exec.ProjectID, ConversationID: exec.ConversationID,
			EmployeeID: exec.EmployeeID, TaskID: str(exec.TaskID), ExecutionID: exec.ID, Activity: true, Summary: "Execution cancelled", Payload: row})
		return err
	})
	if err != nil {
		r.log.Error("record cancellation", "id", exec.ID, "err", err)
	}
}

// Cancel stops an active execution.
func (r *Runner) Cancel(ctx context.Context, workspaceID, execID string) error {
	exec, err := r.db.R.GetExecution(ctx, store.GetExecutionParams{WorkspaceID: workspaceID, ID: execID})
	if err != nil {
		return apperr.NotFound("Execution")
	}
	if exec.Status != "queued" && exec.Status != "running" && exec.Status != "blocked" {
		return apperr.Conflict("This execution already finished.")
	}
	r.mu.Lock()
	cancel := r.running[execID]
	r.mu.Unlock()
	if cancel == nil {
		r.cancelled(ctx, exec)
		return nil
	}
	if ex, ok := r.reg[exec.Provider]; ok {
		_ = ex.Cancel(ctx, execID)
	}
	cancel()
	return nil
}

// Retry starts a new attempt of a failed or cancelled execution, using the current employee/conversation configuration.
func (r *Runner) Retry(ctx context.Context, workspaceID, execID, userID string) (store.Execution, error) {
	orig, err := r.db.R.GetExecution(ctx, store.GetExecutionParams{WorkspaceID: workspaceID, ID: execID})
	if err != nil {
		return store.Execution{}, apperr.NotFound("Execution")
	}
	if orig.Status != "failed" && orig.Status != "cancelled" {
		return store.Execution{}, apperr.Conflict("Only failed or cancelled executions can be retried.")
	}
	if orig.ParentExecutionID != nil {
		return store.Execution{}, apperr.Conflict("Retry the execution that requested this handoff instead.")
	}
	siblings, err := r.db.R.ListExecutions(ctx, store.ListExecutionsParams{WorkspaceID: workspaceID, ConversationID: orig.ConversationID, Lim: 500})
	if err != nil {
		return store.Execution{}, err
	}
	for _, s := range siblings {
		if s.RetryOf != nil && *s.RetryOf == orig.ID {
			return store.Execution{}, apperr.Conflict("This execution was already retried.")
		}
	}
	conv, err := r.db.R.GetConversation(ctx, store.GetConversationParams{WorkspaceID: workspaceID, ID: orig.ConversationID})
	if err != nil {
		return store.Execution{}, apperr.NotFound("Conversation")
	}
	emp, err := r.db.R.GetEmployee(ctx, store.GetEmployeeParams{WorkspaceID: workspaceID, ID: orig.EmployeeID})
	if err != nil {
		return store.Execution{}, apperr.NotFound("Employee")
	}
	var exec store.Execution
	err = r.bus.Tx(ctx, func(tx *events.Tx) error {
		var err error
		exec, err = r.createExecutionTx(ctx, tx, execSpec{Conv: conv, Emp: emp, Prompt: orig.Prompt, Scenario: orig.Scenario, Attempt: orig.Attempt + 1,
			Source: "execution", CreatedBy: "user:" + userID, TaskID: str(orig.TaskID), RetryOf: orig.ID})
		if err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: workspaceID, Type: "execution.retried", ProjectID: conv.ProjectID, ConversationID: conv.ID, EmployeeID: emp.ID,
			TaskID: str(orig.TaskID), ExecutionID: exec.ID, ActorType: "user", ActorID: userID, Activity: true,
			Summary: fmt.Sprintf("Retrying %s's execution (attempt %d)", emp.Name, exec.Attempt), Payload: exec})
		return err
	})
	if err != nil {
		return store.Execution{}, err
	}
	r.launch(exec.ID)
	return exec, nil
}

// ResolveBlocker answers an open blocker and lets the blocked execution continue.
func (r *Runner) ResolveBlocker(ctx context.Context, workspaceID, blockerID, answer, userID string) (store.Blocker, error) {
	b, err := r.db.R.GetBlocker(ctx, store.GetBlockerParams{WorkspaceID: workspaceID, ID: blockerID})
	if err != nil {
		return store.Blocker{}, apperr.NotFound("Blocker")
	}
	r.mu.Lock()
	ch := r.waiting[blockerID]
	r.mu.Unlock()
	if b.Status != "open" || ch == nil {
		return store.Blocker{}, apperr.Conflict("This blocker is no longer waiting for an answer.")
	}
	var resolved store.Blocker
	err = r.bus.Tx(ctx, func(tx *events.Tx) error {
		resolved, err = tx.Q.ResolveBlocker(ctx, store.ResolveBlockerParams{Answer: answer, ResolvedBy: userID, ID: blockerID})
		if err != nil {
			return apperr.Conflict("This blocker was already resolved.")
		}
		if b.MessageID != nil {
			meta := jsonx.Of(map[string]any{"blockerId": b.ID, "status": "resolved", "answer": answer, "options": b.Options})
			if m, err := tx.Q.UpdateMessageMetadata(ctx, store.UpdateMessageMetadataParams{Metadata: meta, ID: *b.MessageID}); err == nil {
				if _, err := tx.Emit(events.New{WorkspaceID: workspaceID, Type: events.MessageUpdated, ConversationID: b.ConversationID, EmployeeID: b.EmployeeID, Payload: m}); err != nil {
					return err
				}
			}
		}
		msg, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: workspaceID, ConversationID: b.ConversationID,
			AuthorType: "user", AuthorID: userID, Kind: "text", Content: answer, Status: "complete", Metadata: jsonx.Of(map[string]any{"blockerId": b.ID})})
		if err != nil {
			return err
		}
		if _, err := tx.Emit(events.New{WorkspaceID: workspaceID, Type: events.MessageCreated, ConversationID: b.ConversationID, Payload: msg}); err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: workspaceID, Type: events.BlockerResolved, ConversationID: b.ConversationID, EmployeeID: b.EmployeeID,
			ExecutionID: b.ExecutionID, TaskID: str(b.TaskID), ActorType: "user", ActorID: userID, Activity: true, Summary: "Blocker resolved: " + answer, Payload: resolved})
		return err
	})
	if err != nil {
		return store.Blocker{}, err
	}
	ch <- answer
	return resolved, nil
}

// ctx helpers used by host.go
func compileContext(ctx context.Context, q *store.Queries, workspaceID, projectID string) string {
	c, err := ctxengine.New(q).Compile(ctx, ctxengine.CompileRequest{WorkspaceID: workspaceID, ProjectID: projectID, MaxRecords: 15})
	if err != nil {
		return ""
	}
	return c.Text
}

// isStaleSessionError reports resume failures where the provider session no longer exists.
func isStaleSessionError(reason string) bool {
	l := strings.ToLower(reason)
	for _, s := range []string{"session not found", "no such session", "unknown session", "thread not found", "no such thread", "resume", "enoent"} {
		if strings.Contains(l, s) {
			return true
		}
	}
	return false
}

var _ = time.Now
