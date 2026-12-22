package orchestrator

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode/utf16"

	"github.com/psylog/relay/internal/agent"
	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/ctxengine"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// env is the executor's window into one execution. It implements executor.Env.
type env struct {
	r           *Runner
	exec        store.Execution
	emp         store.Employee
	conv        store.Conversation
	project     store.Project
	parts       []store.Employee
	session     store.ProviderSession
	sessionMode string
	context     string
	mu          sync.Mutex
	streams     map[string]*stream
	acts        map[string]string // activity key -> message ID
	findings    []executor.Finding

	attachments []executor.Attachment
	output      strings.Builder // text of an artifact draft

	roster string // live workspace roster the model answers read questions from

	agentInstr string       // what this employee may do in Relay, told to the model (empty: nothing)
	calls      []agent.Call // actions the employee asked for in this run
}

// draft reports whether this execution only produces text for an artifact, instead of conversation messages.
func (e *env) draft() bool { return e.exec.Purpose == "artifact" }

// workDir is the project directory, or a private scratch folder when the project has none (or there is no project).
func (e *env) workDir() string {
	if e.project.Directory != "" {
		return e.project.Directory
	}
	base, err := os.UserCacheDir()
	if err != nil {
		base = os.TempDir()
	}
	dir := filepath.Join(base, "Relay", "scratch", e.conv.ID)
	if os.MkdirAll(dir, 0o700) != nil {
		return ""
	}
	return dir
}

type stream struct {
	id        string
	buf       strings.Builder
	offset    int // UTF-16 code units emitted so far
	lastFlush time.Time
}

func (r *Runner) buildEnv(ctx context.Context, exec store.Execution) (*env, error) {
	emp, err := r.db.W.GetEmployee(ctx, store.GetEmployeeParams{WorkspaceID: exec.WorkspaceID, ID: exec.EmployeeID})
	if err != nil {
		return nil, err
	}
	conv, err := r.db.W.GetConversation(ctx, store.GetConversationParams{WorkspaceID: exec.WorkspaceID, ID: exec.ConversationID})
	if err != nil {
		return nil, err
	}
	var project store.Project // zero for conversations that have no project
	if exec.ProjectID != "" {
		if project, err = r.db.W.GetProject(ctx, store.GetProjectParams{WorkspaceID: exec.WorkspaceID, ID: exec.ProjectID}); err != nil {
			return nil, err
		}
	}
	attached, _ := r.db.W.ListLinkedArtifacts(ctx, store.ListLinkedArtifactsParams{TargetType: "conversation", TargetID: conv.ID})
	parts, err := r.db.W.ListConversationParticipants(ctx, conv.ID)
	if err != nil {
		return nil, err
	}
	session, err := r.db.W.GetProviderSession(ctx, exec.ProviderSessionID)
	if err != nil {
		return nil, err
	}
	e := &env{r: r, exec: exec, emp: emp, conv: conv, project: project, parts: parts, session: session, sessionMode: r.sessionMode(ctx), streams: map[string]*stream{}, acts: map[string]string{}}
	e.roster = workspaceSnapshot(ctx, r.db.W, exec.WorkspaceID)
	if exec.ProjectID != "" {
		e.context = compileContext(ctx, r.db.W, exec.WorkspaceID, exec.ProjectID)
	}
	for _, a := range attached {
		e.attachments = append(e.attachments, executor.Attachment{Name: a.Name, Type: a.Type, Content: a.Content})
	}
	if r.agent != nil && exec.Purpose == "turn" {
		e.agentInstr = agent.Instructions(r.agent.Policy(ctx, exec.WorkspaceID), exec.EmployeeID)
	}
	return e, nil
}

// SessionStarted implements executor.SessionObserver: keep the provider session ID even if this run fails or is cancelled,
// so the next turn resumes it instead of starting a new session and re-sending everything.
func (e *env) SessionStarted(ctx context.Context, externalID string) {
	if externalID == "" || externalID == e.session.ExternalID {
		return
	}
	if err := e.r.db.W.SetProviderSessionExternalID(ctx, store.SetProviderSessionExternalIDParams{ExternalID: externalID, ID: e.session.ID}); err != nil {
		e.r.log.Warn("save provider session id", "session", e.session.ID, "err", err)
		return
	}
	e.session.ExternalID = externalID
}

func (e *env) request() executor.ExecutionRequest {
	req := executor.ExecutionRequest{ExecutionID: e.exec.ID, WorkspaceID: e.exec.WorkspaceID, ProjectID: e.exec.ProjectID, ProjectName: e.project.Name,
		Directory: e.workDir(), ConversationID: e.exec.ConversationID, Employee: participant(e.emp), Provider: e.exec.Provider, Model: e.exec.Model,
		Effort: e.exec.Effort, Prompt: e.exec.Prompt, Scenario: e.exec.Scenario, Attempt: int(e.exec.Attempt), ContextText: e.context, SessionKey: e.session.ID, SessionID: e.session.ExternalID, SessionMode: e.sessionMode, SentContextHash: e.session.ContextHash,
		Purpose: e.exec.Purpose, Instructions: employeeInstructions(e.emp), ReadOnly: !e.emp.CanEditFiles, Attachments: e.attachments, Projectless: e.exec.ProjectID == "", AgentInstructions: e.agentInstr, WorkspaceSnapshot: e.roster}
	for _, p := range e.parts {
		req.Participants = append(req.Participants, participant(p))
	}
	return req
}

func employeeInstructions(e store.Employee) string {
	var parts []string
	if s := strings.TrimSpace(e.Responsibilities); s != "" {
		parts = append(parts, "Responsibilities: "+s)
	}
	if s := strings.TrimSpace(e.Instructions); s != "" {
		parts = append(parts, s)
	}
	return strings.Join(parts, "\n")
}

func participant(e store.Employee) executor.Participant {
	return executor.Participant{ID: e.ID, Name: e.Name, Role: e.Role}
}

func utf16Len(s string) int { return len(utf16.Encode([]rune(s))) }

// Emit implements executor.EventEmitter.
func (e *env) Emit(ctx context.Context, ev executor.Event) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	switch v := ev.(type) {
	case executor.MessageStart:
		return e.startMessage(ctx, v.Key)
	case executor.MessageDelta:
		return e.delta(ctx, v)
	case executor.MessageEnd:
		return e.endMessage(ctx, v.Key, false)
	case executor.Activity:
		return e.activity(ctx, v)
	case executor.Progress:
		pct := v.Percent
		if pct < 0 {
			pct = 0
		}
		if pct > 100 {
			pct = 100
		}
		if err := e.r.db.W.SetExecutionProgress(ctx, store.SetExecutionProgressParams{Progress: int64(pct), ProgressLabel: v.Label, ID: e.exec.ID}); err != nil {
			return err
		}
		e.r.bus.Ephemeral(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.ExecutionProgress, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
			EmployeeID: e.exec.EmployeeID, ExecutionID: e.exec.ID, Payload: map[string]any{"executionId": e.exec.ID, "employeeId": e.exec.EmployeeID, "percent": pct, "label": v.Label}})
	}
	return nil
}

func (e *env) startMessage(ctx context.Context, key string) error {
	if e.draft() {
		e.mu.Lock()
		e.streams[key] = &stream{id: "draft:" + e.exec.ID, lastFlush: time.Now()}
		e.mu.Unlock()
		return nil
	}
	return e.r.bus.Tx(ctx, func(tx *events.Tx) error {
		m, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: e.exec.WorkspaceID, ConversationID: e.exec.ConversationID,
			AuthorType: "employee", AuthorID: e.exec.EmployeeID, Kind: "text", Status: "streaming", ExecutionID: ptr(e.exec.ID), Metadata: jsonx.JSON("{}")})
		if err != nil {
			return err
		}
		e.mu.Lock()
		e.streams[key] = &stream{id: m.ID, lastFlush: time.Now()}
		e.mu.Unlock()
		_, err = tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.MessageCreated, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
			EmployeeID: e.exec.EmployeeID, ExecutionID: e.exec.ID, ActorType: "employee", ActorID: e.exec.EmployeeID, Payload: m})
		return err
	})
}

func (e *env) delta(ctx context.Context, v executor.MessageDelta) error {
	e.mu.Lock()
	s := e.streams[v.Key]
	e.mu.Unlock()
	if s == nil {
		return fmt.Errorf("delta for unknown message %q", v.Key)
	}
	offset := s.offset
	s.buf.WriteString(v.Text)
	s.offset += utf16Len(v.Text)
	if e.draft() { // drafts stream to the open "create artifact" view only; nothing is posted to the conversation
		e.r.bus.Ephemeral(events.New{WorkspaceID: e.exec.WorkspaceID, Type: "artifact.draft.delta", ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
			EmployeeID: e.exec.EmployeeID, ExecutionID: e.exec.ID, Payload: map[string]any{"executionId": e.exec.ID, "offset": offset, "text": v.Text}})
		return nil
	}
	e.r.bus.Ephemeral(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.MessageDelta, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
		EmployeeID: e.exec.EmployeeID, ExecutionID: e.exec.ID, Payload: map[string]any{"messageId": s.id, "offset": offset, "text": v.Text}})
	if time.Since(s.lastFlush) > 250*time.Millisecond {
		s.lastFlush = time.Now()
		return e.r.db.W.UpdateMessageContent(ctx, store.UpdateMessageContentParams{Content: s.buf.String(), ID: s.id})
	}
	return nil
}

func (e *env) endMessage(ctx context.Context, key string, failed bool) error {
	e.mu.Lock()
	s := e.streams[key]
	delete(e.streams, key)
	e.mu.Unlock()
	if s == nil {
		return nil
	}
	status := "complete"
	if failed {
		status = "failed"
	}
	if e.draft() {
		e.output.WriteString(s.buf.String())
		return e.r.db.W.SetExecutionOutput(ctx, store.SetExecutionOutputParams{Output: e.output.String(), ID: e.exec.ID})
	}
	content := s.buf.String()
	if e.r.agent != nil && !failed && !e.draft() {
		// Actions the employee asked for are carried out after the run (and refused when not allowed, even if the
		// model was never told about them); the chat shows the reply without the blocks.
		var calls []agent.Call
		if content, calls = agent.Extract(content); len(calls) > 0 {
			e.mu.Lock()
			e.calls = append(e.calls, calls...)
			e.mu.Unlock()
		}
	}
	return e.r.bus.Tx(ctx, func(tx *events.Tx) error {
		m, err := tx.Q.FinishMessage(ctx, store.FinishMessageParams{Content: content, Status: status, Metadata: jsonx.JSON("{}"), ID: s.id})
		if err != nil {
			return err
		}
		if err := tx.Q.TouchConversation(ctx, e.exec.ConversationID); err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.MessageCompleted, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
			EmployeeID: e.exec.EmployeeID, ExecutionID: e.exec.ID, Payload: m})
		return err
	})
}

// closeStreams finishes messages the executor left open (for example after an error or cancellation).
func (e *env) closeStreams(ctx context.Context, failed bool) {
	e.mu.Lock()
	keys := make([]string, 0, len(e.streams))
	for k := range e.streams {
		keys = append(keys, k)
	}
	e.mu.Unlock()
	for _, k := range keys {
		_ = e.endMessage(ctx, k, failed)
	}
}

func (e *env) activity(ctx context.Context, v executor.Activity) error {
	if e.draft() {
		return nil
	}
	meta := jsonx.Of(map[string]any{"key": v.Key, "tool": v.Tool, "title": v.Title, "detail": v.Detail, "status": string(v.Status)})
	e.mu.Lock()
	id, existing := e.acts[v.Key]
	e.mu.Unlock()
	return e.r.bus.Tx(ctx, func(tx *events.Tx) error {
		if existing {
			m, err := tx.Q.UpdateMessageMetadata(ctx, store.UpdateMessageMetadataParams{Metadata: meta, ID: id})
			if err != nil {
				return err
			}
			_, err = tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.MessageUpdated, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
				EmployeeID: e.exec.EmployeeID, ExecutionID: e.exec.ID, Payload: m})
			return err
		}
		m, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: e.exec.WorkspaceID, ConversationID: e.exec.ConversationID,
			AuthorType: "employee", AuthorID: e.exec.EmployeeID, Kind: "activity", Content: v.Title, Status: "complete", ExecutionID: ptr(e.exec.ID), Metadata: meta})
		if err != nil {
			return err
		}
		e.mu.Lock()
		e.acts[v.Key] = m.ID
		e.mu.Unlock()
		_, err = tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.MessageCreated, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
			EmployeeID: e.exec.EmployeeID, ExecutionID: e.exec.ID, Payload: m})
		return err
	})
}

// RequestInput implements executor.Host: pause the execution until a user resolves the blocker.
func (e *env) RequestInput(ctx context.Context, req executor.InputRequest) (string, error) {
	blockerID := ids.New(ids.Blocker)
	ch := make(chan string, 1)
	e.r.mu.Lock()
	e.r.waiting[blockerID] = ch
	e.r.mu.Unlock()
	defer func() {
		e.r.mu.Lock()
		delete(e.r.waiting, blockerID)
		e.r.mu.Unlock()
	}()
	opts := req.Options
	if opts == nil {
		opts = []string{}
	}
	wctx := context.WithoutCancel(ctx)
	err := e.r.bus.Tx(wctx, func(tx *events.Tx) error {
		msg, err := tx.Q.CreateMessage(wctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: e.exec.WorkspaceID, ConversationID: e.exec.ConversationID,
			AuthorType: "employee", AuthorID: e.exec.EmployeeID, Kind: "blocker", Content: req.Question, Status: "complete", ExecutionID: ptr(e.exec.ID),
			Metadata: jsonx.Of(map[string]any{"blockerId": blockerID, "status": "open", "options": opts})})
		if err != nil {
			return err
		}
		b, err := tx.Q.CreateBlocker(wctx, store.CreateBlockerParams{ID: blockerID, WorkspaceID: e.exec.WorkspaceID, ConversationID: e.exec.ConversationID,
			ExecutionID: e.exec.ID, EmployeeID: e.exec.EmployeeID, TaskID: e.exec.TaskID, MessageID: ptr(msg.ID), Question: req.Question, Options: jsonx.Of(opts)})
		if err != nil {
			return err
		}
		row, err := tx.Q.SetExecutionStatus(wctx, store.SetExecutionStatusParams{Status: "blocked", ID: e.exec.ID})
		if err != nil {
			return err
		}
		if e.exec.TaskID != nil {
			if _, err := e.r.setTaskStatusTx(wctx, tx, e.exec.WorkspaceID, *e.exec.TaskID, "blocked", req.Question); err != nil {
				return err
			}
		}
		if err := e.r.refreshEmployeeTx(wctx, tx, e.exec.WorkspaceID, e.exec.EmployeeID); err != nil {
			return err
		}
		base := events.New{WorkspaceID: e.exec.WorkspaceID, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID, EmployeeID: e.exec.EmployeeID,
			TaskID: str(e.exec.TaskID), ExecutionID: e.exec.ID, ActorType: "employee", ActorID: e.exec.EmployeeID}
		for _, x := range []struct {
			typ, summary string
			act          bool
			payload      any
		}{
			{events.MessageCreated, "", false, msg},
			{events.BlockerOpened, fmt.Sprintf("%s is blocked: %s", e.emp.Name, req.Question), true, b},
			{events.ExecutionBlocked, "", false, row},
		} {
			n := base
			n.Type, n.Summary, n.Activity, n.Payload = x.typ, x.summary, x.act, x.payload
			if _, err := tx.Emit(n); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	var answer string
	select {
	case answer = <-ch:
	case <-ctx.Done():
		return "", ctx.Err()
	}
	err = e.r.bus.Tx(wctx, func(tx *events.Tx) error {
		row, err := tx.Q.SetExecutionStatus(wctx, store.SetExecutionStatusParams{Status: "running", ID: e.exec.ID})
		if err != nil {
			return err
		}
		if e.exec.TaskID != nil {
			if _, err := e.r.setTaskStatusTx(wctx, tx, e.exec.WorkspaceID, *e.exec.TaskID, "in_progress", ""); err != nil {
				return err
			}
		}
		if err := e.r.refreshEmployeeTx(wctx, tx, e.exec.WorkspaceID, e.exec.EmployeeID); err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.ExecutionResumed, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
			EmployeeID: e.exec.EmployeeID, TaskID: str(e.exec.TaskID), ExecutionID: e.exec.ID, Activity: true, Summary: fmt.Sprintf("%s resumed work", e.emp.Name), Payload: row})
		return err
	})
	return answer, err
}

// Handoff implements executor.Host: create the delegate's task and execution, run it, and return its result.
func (e *env) Handoff(ctx context.Context, req executor.HandoffRequest) (executor.HandoffResult, error) {
	var to store.Employee
	for _, p := range e.parts {
		if p.ID == req.ToEmployeeID {
			to = p
		}
	}
	if to.ID == "" {
		return executor.HandoffResult{}, &executor.ExecutionError{Reason: "The handoff target is not part of this conversation."}
	}
	wctx := context.WithoutCancel(ctx)
	var h store.Handoff
	var child store.Execution
	err := e.r.bus.Tx(wctx, func(tx *events.Tx) error {
		var err error
		child, err = e.r.createExecutionTx(wctx, tx, execSpec{Conv: e.conv, Emp: to, Prompt: req.Request, Scenario: executor.ScenarioReview, Attempt: 1,
			Source: "handoff", CreatedBy: "employee:" + e.emp.ID, Parent: e.exec.ID, TaskTitle: req.Title, TaskDesc: req.Request})
		if err != nil {
			return err
		}
		if e.exec.TaskID != nil && child.TaskID != nil {
			if err := tx.Q.AddTaskDependency(wctx, store.AddTaskDependencyParams{TaskID: *e.exec.TaskID, DependsOnTaskID: *child.TaskID}); err != nil {
				return err
			}
			if _, err := e.r.setTaskStatusTx(wctx, tx, e.exec.WorkspaceID, *e.exec.TaskID, "in_review", ""); err != nil {
				return err
			}
		}
		h, err = tx.Q.CreateHandoff(wctx, store.CreateHandoffParams{ID: ids.New(ids.Handoff), WorkspaceID: e.exec.WorkspaceID, ProjectID: e.exec.ProjectID,
			ConversationID: e.exec.ConversationID, FromEmployeeID: e.emp.ID, ToEmployeeID: to.ID, FromExecutionID: e.exec.ID, TaskID: child.TaskID, Title: req.Title, Request: req.Request})
		if err != nil {
			return err
		}
		if h, err = tx.Q.UpdateHandoff(wctx, store.UpdateHandoffParams{Status: "in_progress", ToExecutionID: ptr(child.ID), Result: "", ID: h.ID}); err != nil {
			return err
		}
		msg, err := tx.Q.CreateMessage(wctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: e.exec.WorkspaceID, ConversationID: e.exec.ConversationID,
			AuthorType: "employee", AuthorID: e.emp.ID, Kind: "handoff", Content: fmt.Sprintf("%s handed off to %s: %s", e.emp.Name, to.Name, req.Title), Status: "complete",
			ExecutionID: ptr(e.exec.ID), Metadata: jsonx.Of(map[string]any{"handoffId": h.ID, "fromEmployeeId": e.emp.ID, "toEmployeeId": to.ID, "title": req.Title, "status": "in_progress"})})
		if err != nil {
			return err
		}
		base := events.New{WorkspaceID: e.exec.WorkspaceID, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID, EmployeeID: to.ID, TaskID: str(child.TaskID), ExecutionID: child.ID}
		n := base
		n.Type, n.Payload = events.MessageCreated, msg
		if _, err := tx.Emit(n); err != nil {
			return err
		}
		n = base
		n.Type, n.Activity, n.ActorType, n.ActorID = events.HandoffRequested, true, "employee", e.emp.ID
		n.Summary, n.Payload = fmt.Sprintf("%s asked %s: %s", e.emp.Name, to.Name, req.Title), h
		_, err = tx.Emit(n)
		return err
	})
	if err != nil {
		return executor.HandoffResult{}, err
	}
	out := e.r.execute(ctx, child.ID)
	status, summary := "completed", out.Result.Summary
	if out.Err != nil {
		status, summary = "failed", out.Err.Error()
	}
	err = e.r.bus.Tx(wctx, func(tx *events.Tx) error {
		done, err := tx.Q.UpdateHandoff(wctx, store.UpdateHandoffParams{Status: status, ToExecutionID: ptr(child.ID), Result: summary, ID: h.ID})
		if err != nil {
			return err
		}
		meta := jsonx.Of(map[string]any{"handoffId": h.ID, "fromEmployeeId": e.emp.ID, "toEmployeeId": to.ID, "title": req.Title, "status": status, "findings": len(out.Findings)})
		note := fmt.Sprintf("%s finished %q with %d findings. %s has been notified.", to.Name, req.Title, len(out.Findings), e.emp.Name)
		if status == "failed" {
			note = fmt.Sprintf("%s could not complete %q. %s has been notified.", to.Name, req.Title, e.emp.Name)
		}
		msg, err := tx.Q.CreateMessage(wctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: e.exec.WorkspaceID, ConversationID: e.exec.ConversationID,
			AuthorType: "system", Kind: "handoff", Content: note, Status: "complete", ExecutionID: ptr(e.exec.ID), Metadata: meta})
		if err != nil {
			return err
		}
		if _, err := tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.MessageCreated, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID, Payload: msg}); err != nil {
			return err
		}
		if e.exec.TaskID != nil {
			if _, err := e.r.setTaskStatusTx(wctx, tx, e.exec.WorkspaceID, *e.exec.TaskID, "in_progress", ""); err != nil {
				return err
			}
		}
		_, err = tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.HandoffCompleted, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
			EmployeeID: e.emp.ID, TaskID: str(child.TaskID), ExecutionID: e.exec.ID, ActorType: "employee", ActorID: to.ID, Activity: true,
			Summary: fmt.Sprintf("%s completed %q; %s notified", to.Name, req.Title, e.emp.Name), Payload: map[string]any{"handoff": done, "findings": out.Findings}})
		return err
	})
	if err != nil {
		return executor.HandoffResult{}, err
	}
	if out.Err != nil {
		return executor.HandoffResult{}, &executor.ExecutionError{Reason: fmt.Sprintf("%s could not complete the handoff: %v", to.Name, out.Err)}
	}
	return executor.HandoffResult{Summary: summary, Findings: out.Findings}, nil
}

// RecordFindings implements executor.Host.
func (e *env) RecordFindings(ctx context.Context, findings []executor.Finding) error {
	e.findings = append(e.findings, findings...)
	return e.r.bus.Tx(ctx, func(tx *events.Tx) error {
		repo := ctxengine.New(tx.Q)
		for _, f := range findings {
			rec, err := repo.Create(ctx, ctxengine.NewRecord{WorkspaceID: e.exec.WorkspaceID, ProjectID: e.exec.ProjectID, Kind: ctxengine.KindFinding,
				Title: f.Title, Body: f.Detail, Severity: f.Severity, AuthorType: "employee", AuthorID: e.emp.ID,
				Evidence: []ctxengine.Evidence{{Kind: "execution", Ref: e.exec.ID, Excerpt: f.Evidence}}})
			if err != nil {
				return err
			}
			if _, err := tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: "context.finding_recorded", ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
				EmployeeID: e.emp.ID, ExecutionID: e.exec.ID, ActorType: "employee", ActorID: e.emp.ID, Activity: true,
				Summary: fmt.Sprintf("%s recorded a %s finding: %s", e.emp.Name, f.Severity, f.Title), Payload: rec}); err != nil {
				return err
			}
		}
		return nil
	})
}

// PublishDecision implements executor.Host.
func (e *env) PublishDecision(ctx context.Context, d executor.Decision) error {
	return e.r.bus.Tx(ctx, func(tx *events.Tx) error {
		var evidence []ctxengine.Evidence
		for _, ev := range d.Evidence {
			evidence = append(evidence, ctxengine.Evidence{Kind: "url", Ref: ev, Excerpt: ev})
		}
		evidence = append(evidence, ctxengine.Evidence{Kind: "execution", Ref: e.exec.ID})
		rec, err := ctxengine.New(tx.Q).Create(ctx, ctxengine.NewRecord{WorkspaceID: e.exec.WorkspaceID, ProjectID: e.exec.ProjectID, Kind: ctxengine.KindDecision,
			Title: d.Title, Body: d.Body, AuthorType: "employee", AuthorID: e.emp.ID, Evidence: evidence})
		if err != nil {
			return err
		}
		if _, err := tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.ContextDecision, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
			EmployeeID: e.emp.ID, ExecutionID: e.exec.ID, ActorType: "employee", ActorID: e.emp.ID, Activity: true,
			Summary: fmt.Sprintf("%s published a decision: %s", e.emp.Name, d.Title), Payload: rec}); err != nil {
			return err
		}
		var names []string
		for _, p := range e.parts {
			if p.ID == e.emp.ID {
				continue
			}
			names = append(names, p.Name)
			if _, err := tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.ContextChanged, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID,
				EmployeeID: p.ID, ExecutionID: e.exec.ID, ActorType: "employee", ActorID: e.emp.ID, Activity: true,
				Summary: fmt.Sprintf("%s received a context update: %s", p.Name, d.Title),
				Payload: map[string]any{"recordId": rec.ID, "title": d.Title, "recipientId": p.ID, "revision": rec.Revision, "simulated": true}}); err != nil {
				return err
			}
		}
		note := fmt.Sprintf("Decision published: %s.", d.Title)
		if len(names) > 0 {
			note += " Context change delivered to " + strings.Join(names, ", ") + "."
		}
		msg, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: e.exec.WorkspaceID, ConversationID: e.exec.ConversationID,
			AuthorType: "system", Kind: "context", Content: note, Status: "complete", ExecutionID: ptr(e.exec.ID),
			Metadata: jsonx.Of(map[string]any{"recordId": rec.ID, "title": d.Title, "recipients": names, "authorId": e.emp.ID})})
		if err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: e.exec.WorkspaceID, Type: events.MessageCreated, ProjectID: e.exec.ProjectID, ConversationID: e.exec.ConversationID, Payload: msg})
		return err
	})
}

var (
	_ executor.Env = (*env)(nil)
	_              = apperr.New
)
