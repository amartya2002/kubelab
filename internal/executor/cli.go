package executor

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"
)

// cliSpec describes one provider CLI invocation. The parser turns the CLI's JSONL stdout into executor events.
type cliSpec struct {
	Name     string // display name, used in errors
	Bin      string // binary name on PATH
	Args     []string
	Stdin    string
	Dir      string
	Parse    func(line []byte, s *sink)
	ID       string
	Req      ExecutionRequest
	Registry *ProcessRegistry
}

// sink translates provider output into executor events and accumulates the result.
type sink struct {
	ctx  context.Context
	env  Env
	err  error // first emit error; stops further emits
	seq  int
	open string // key of the currently open streamed message

	Summary      strings.Builder
	InputTokens  int
	OutputTokens int
	CachedTokens int
	Failure      string // provider-reported failure reason
	ExternalID   string
	acts         map[string]bool
}

func newSink(ctx context.Context, env Env) *sink {
	return &sink{ctx: ctx, env: env, acts: map[string]bool{}}
}

func (s *sink) emit(ev Event) {
	if s.err != nil {
		return
	}
	s.err = s.env.Emit(s.ctx, ev)
}

// session records the provider session ID and reports it at once, so it survives a failed or cancelled run.
func (s *sink) session(id string) {
	if id == "" || id == s.ExternalID {
		return
	}
	s.ExternalID = id
	notifySession(s.ctx, s.env, id)
}

// message emits a complete assistant message.
func (s *sink) message(text string) {
	if strings.TrimSpace(text) == "" {
		return
	}
	s.startMessage()
	s.delta(text)
	s.endMessage()
}

func (s *sink) startMessage() {
	if s.open != "" {
		return
	}
	s.seq++
	s.open = fmt.Sprintf("m%d", s.seq)
	s.emit(MessageStart{Key: s.open})
}

func (s *sink) delta(text string) {
	if s.open == "" {
		s.startMessage()
	}
	s.Summary.WriteString(text)
	s.emit(MessageDelta{Key: s.open, Text: text})
}

func (s *sink) endMessage() {
	if s.open == "" {
		return
	}
	s.emit(MessageEnd{Key: s.open})
	s.Summary.WriteString("\n\n")
	s.open = ""
}

// activity upserts a tool step.
func (s *sink) activity(key, tool, title, detail string, st ActivityStatus) {
	s.emit(Activity{Key: key, Tool: tool, Title: title, Detail: clip(detail, 1500), Status: st})
}

func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

// runCLI runs the provider CLI to completion, streaming events through its parser.
func runCLI(ctx context.Context, spec cliSpec, env Env) (ExecutionResult, error) {
	path, err := exec.LookPath(spec.Bin)
	if err != nil {
		return ExecutionResult{}, &ExecutionError{Reason: fmt.Sprintf("%s CLI %q was not found on PATH. Install it and sign in, then retry.", spec.Name, spec.Bin), Retryable: true}
	}
	if spec.Dir == "" {
		return ExecutionResult{}, &ExecutionError{Reason: "No working folder is available for " + spec.Name + ". Choose a project directory in the project settings."}
	}
	if st, err := os.Stat(spec.Dir); err != nil || !st.IsDir() {
		return ExecutionResult{}, &ExecutionError{Reason: fmt.Sprintf("Project directory %q does not exist or is not a directory.", spec.Dir)}
	}

	cmd := exec.CommandContext(ctx, path, spec.Args...)
	cmd.Dir = spec.Dir
	cmd.WaitDelay = 3 * time.Second
	if spec.Stdin != "" {
		cmd.Stdin = strings.NewReader(spec.Stdin)
	}
	var stderr tailBuffer
	cmd.Stderr = &stderr
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return ExecutionResult{}, err
	}
	if err := cmd.Start(); err != nil {
		return ExecutionResult{}, &ExecutionError{Reason: fmt.Sprintf("Could not start %s: %v", spec.Name, err), Retryable: true}
	}
	if spec.Registry != nil {
		spec.Registry.track(spec.ID, cmd, spec.Req, spec.Bin, spec.Args)
		defer spec.Registry.untrack(spec.ID)
	}

	s := newSink(ctx, env)
	sc := bufio.NewScanner(stdout)
	sc.Buffer(make([]byte, 0, 64*1024), 16*1024*1024)
	for sc.Scan() {
		line := bytes.TrimSpace(sc.Bytes())
		if len(line) == 0 || line[0] != '{' {
			continue // banners and log lines
		}
		spec.Parse(line, s)
		if s.err != nil {
			break
		}
	}
	scanErr := sc.Err()
	if s.err != nil || scanErr != nil {
		// Stop reading; make sure the process does not linger.
		_ = cmd.Cancel()
	}
	waitErr := cmd.Wait()
	s.endMessage()

	if err := ctx.Err(); err != nil {
		return ExecutionResult{}, err
	}
	if s.err != nil {
		return ExecutionResult{}, s.err
	}
	if s.Failure != "" {
		return ExecutionResult{}, providerFailure(s.Failure)
	}
	if waitErr != nil {
		var ee *exec.ExitError
		reason := fmt.Sprintf("%s exited with an error: %v", spec.Name, waitErr)
		if errors.As(waitErr, &ee) {
			reason = fmt.Sprintf("%s exited with status %d", spec.Name, ee.ExitCode())
		}
		if t := stderr.String(); t != "" {
			reason += ": " + t
		}
		return ExecutionResult{}, &ExecutionError{Reason: reason, Retryable: true}
	}
	if scanErr != nil {
		return ExecutionResult{}, &ExecutionError{Reason: fmt.Sprintf("reading %s output: %v", spec.Name, scanErr)}
	}
	return ExecutionResult{Summary: strings.TrimSpace(s.Summary.String()), InputTokens: s.InputTokens, CachedInputTokens: s.CachedTokens, OutputTokens: s.OutputTokens, ExternalID: s.ExternalID}, nil
}

// runNativeCompact invokes the provider's interactive slash command against its latest local session.
// Print mode cannot execute built-in slash commands, so compaction must use the native REPL path.
func runNativeCompact(ctx context.Context, name, bin string, args []string, req ExecutionRequest, registry *ProcessRegistry) (ExecutionResult, error) {
	if req.SessionID == "" {
		return ExecutionResult{}, &ExecutionError{Reason: "There is no " + name + " session to compact yet. Send a message first."}
	}
	path, err := exec.LookPath(bin)
	if err != nil {
		return ExecutionResult{}, &ExecutionError{Reason: fmt.Sprintf("%s CLI %q was not found on PATH. Install it and sign in, then retry.", name, bin), Retryable: true}
	}
	if req.Directory == "" {
		return ExecutionResult{}, &ExecutionError{Reason: "No working folder is available for " + name + ". Choose a project directory in the project settings."}
	}
	if st, err := os.Stat(req.Directory); err != nil || !st.IsDir() {
		return ExecutionResult{}, &ExecutionError{Reason: fmt.Sprintf("Project directory %q does not exist or is not a directory.", req.Directory)}
	}
	cmd := exec.CommandContext(ctx, path, args...)
	cmd.Dir = req.Directory
	cmd.Stdin = strings.NewReader("/compact\n")
	var stderr tailBuffer
	cmd.Stderr = &stderr
	if err := cmd.Start(); err != nil {
		return ExecutionResult{}, &ExecutionError{Reason: fmt.Sprintf("Could not start %s: %v", name, err), Retryable: true}
	}
	if registry != nil {
		registry.track(req.ExecutionID, cmd, req, bin, args)
		defer registry.untrack(req.ExecutionID)
	}
	if err := cmd.Wait(); err != nil {
		if ctx.Err() != nil {
			return ExecutionResult{}, ctx.Err()
		}
		reason := fmt.Sprintf("%s exited with an error: %v", name, err)
		if stderr.String() != "" {
			reason += ": " + stderr.String()
		}
		return ExecutionResult{}, &ExecutionError{Reason: reason, Retryable: true}
	}
	return ExecutionResult{Summary: "Context compacted."}, nil
}

// tailBuffer keeps the last few KB written to it (provider stderr).
type tailBuffer struct{ b []byte }

func (t *tailBuffer) Write(p []byte) (int, error) {
	t.b = append(t.b, p...)
	if len(t.b) > 4096 {
		t.b = t.b[len(t.b)-4096:]
	}
	return len(p), nil
}

func (t *tailBuffer) String() string { return strings.TrimSpace(string(t.b)) }

// buildPrompt composes the instructions every CLI receives: who the employee is, project context, then the task.
func buildPrompt(req ExecutionRequest) string {
	var b strings.Builder
	if req.ProjectName != "" {
		fmt.Fprintf(&b, "You are %s, %s, an AI employee working in the Relay workspace on the project %q.", req.Employee.Name, article(req.Employee.Role), req.ProjectName)
	} else {
		fmt.Fprintf(&b, "You are %s, %s, an AI employee working in the Relay workspace.", req.Employee.Name, article(req.Employee.Role))
	}
	var others []string
	for _, p := range req.Participants {
		if p.ID != req.Employee.ID {
			others = append(others, fmt.Sprintf("%s (%s)", p.Name, p.Role))
		}
	}
	if len(others) > 0 {
		fmt.Fprintf(&b, " Other participants in this conversation: %s. They are in the conversation but only receive messages that @mention them, so do not say they are absent; if the user wants them to answer, tell the user to @mention them.", strings.Join(others, ", "))
	}
	switch {
	case req.Purpose == "artifact":
		b.WriteString(" Write the requested document as plain Markdown in your reply. Do not change any files and do not run commands.")
	case req.Projectless:
		b.WriteString(" This is a general conversation that is not tied to a project; the current directory is a scratch folder. Be concise.")
	default:
		b.WriteString(" Work in the current directory, which is the project directory. Be concise and report what you changed.")
	}
	if req.ReadOnly {
		b.WriteString(" You must not modify any files; answer and advise only.")
	}
	if req.ReadOnly && !req.Projectless && req.Purpose != "artifact" {
		b.WriteString(" Inspect the relevant source, configuration, and tests using read-only commands when needed. Diagnose the root cause, explain the evidence, and give a concrete solution with exact file changes or a unified diff for the owner to apply. If evidence is insufficient, state what is missing. Do not claim a fix was applied.")
	}
	if s := strings.TrimSpace(req.Instructions); s != "" {
		b.WriteString("\n\nYour standing instructions:\n" + s)
	}
	if s := strings.TrimSpace(req.WorkspaceSnapshot); s != "" {
		b.WriteString("\n\nWorkspace roster (live counts; answer questions about teams, subteams, employees and projects from this; never say you cannot see them):\n" + s)
	}
	if strings.TrimSpace(req.ContextText) != "" {
		b.WriteString("\n\nProject context:\n" + strings.TrimSpace(req.ContextText))
	}
	if s := strings.TrimSpace(req.AgentInstructions); s != "" {
		b.WriteString("\n\n" + s)
	}
	for _, a := range req.Attachments {
		fmt.Fprintf(&b, "\n\nAttached %s %q (provided by the user as context):\n%s", a.Type, a.Name, strings.TrimSpace(a.Content))
	}
	return b.String()
}

// contextHash identifies the instructions/context block (everything buildPrompt adds besides the task).
func contextHash(req ExecutionRequest) string {
	sum := sha256.Sum256([]byte(buildPrompt(req)))
	return hex.EncodeToString(sum[:8])
}

// needsPreamble reports whether the session must be sent the instructions/context block now:
// on its first turn, or when that block changed since it was last sent.
func needsPreamble(req ExecutionRequest) bool {
	return req.SessionID == "" || req.SentContextHash != contextHash(req)
}

// composePrompt is the user message for CLIs that take no separate system prompt. The (large) instructions and
// context block is included only when the session does not already hold it, so a resumed session pays for it once.
func composePrompt(req ExecutionRequest) (prompt, hash string) {
	if !needsPreamble(req) {
		return req.Prompt, ""
	}
	h := contextHash(req)
	if req.SessionID == "" {
		return buildPrompt(req) + "\n\nTask:\n" + req.Prompt, h
	}
	return "Updated instructions and context (supersedes anything earlier):\n\n" + buildPrompt(req) + "\n\nTask:\n" + req.Prompt, h
}

func article(role string) string {
	if role == "" {
		return "a team member"
	}
	r := strings.ToLower(role)
	if strings.ContainsAny(r[:1], "aeiou") {
		return "an " + role
	}
	return "a " + role
}

// jsonObj is a loosely typed JSON object with safe accessors.
type jsonObj map[string]any

func parseObj(line []byte) (jsonObj, bool) {
	var o jsonObj
	if err := json.Unmarshal(line, &o); err != nil {
		return nil, false
	}
	return o, true
}

func (o jsonObj) str(k string) string {
	s, _ := o[k].(string)
	return s
}

func (o jsonObj) obj(k string) jsonObj {
	m, _ := o[k].(map[string]any)
	return jsonObj(m)
}

func (o jsonObj) num(k string) int {
	f, _ := o[k].(float64)
	return int(f)
}

func (o jsonObj) list(k string) []jsonObj {
	arr, _ := o[k].([]any)
	var out []jsonObj
	for _, v := range arr {
		if m, ok := v.(map[string]any); ok {
			out = append(out, jsonObj(m))
		}
	}
	return out
}

// toolDetail picks the most informative short field from a tool input.
func toolDetail(in jsonObj) string {
	for _, k := range []string{"command", "file_path", "filePath", "path", "pattern", "query", "url", "description", "prompt"} {
		if s := in.str(k); s != "" {
			return s
		}
	}
	if len(in) == 0 {
		return ""
	}
	b, _ := json.Marshal(in)
	return string(b)
}
