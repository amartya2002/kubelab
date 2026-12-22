package executor

import (
	"context"
	"fmt"
	"strings"
)

// CodexExecutor runs `codex exec --json` and maps its JSONL events.
type CodexExecutor struct {
	registry   *ProcessRegistry
	persistent *CodexSessionManager
}

// NewCodexExecutor returns the adapter.
func NewCodexExecutor(registry ...*ProcessRegistry) *CodexExecutor {
	var r *ProcessRegistry
	if len(registry) > 0 {
		r = registry[0]
	}
	return &CodexExecutor{registry: r}
}

func NewCodexExecutorWithManager(registry *ProcessRegistry, manager *CodexSessionManager) *CodexExecutor {
	return &CodexExecutor{registry: registry, persistent: manager}
}

// Provider implements Executor.
func (*CodexExecutor) Provider() string { return "codex" }

func (e *CodexExecutor) CloseSession(ctx context.Context, id string) error {
	if e.persistent == nil {
		return nil
	}
	return e.persistent.Close(ctx, id)
}

func (e *CodexExecutor) CloseAll(ctx context.Context) error {
	if e.persistent == nil {
		return nil
	}
	return e.persistent.CloseAll(ctx)
}

// Cancel implements Executor; context cancellation kills the process.
func (*CodexExecutor) Cancel(context.Context, string) error { return nil }

// Start implements Executor.
func (e *CodexExecutor) Start(ctx context.Context, req ExecutionRequest, env Env) (ExecutionResult, error) {
	if req.SessionMode == "persistent" && e.persistent != nil {
		return e.persistent.Turn(ctx, req, env)
	}
	if IsCompact(req.Prompt) {
		return runNativeCompact(ctx, "Codex", "codex", []string{"resume", req.SessionID}, req, e.registry)
	}
	args := []string{"exec", "--json", "--skip-git-repo-check", "-C", req.Directory}
	if req.SessionID != "" {
		args = append(args, "resume", req.SessionID)
	} else {
		args = append(args, "-s", codexSandbox(req))
	}
	if req.Model != "" && req.SessionID == "" {
		args = append(args, "-m", req.Model)
	}
	if req.Effort != "" && req.SessionID == "" {
		args = append(args, "-c", fmt.Sprintf("model_reasoning_effort=%q", req.Effort))
	}
	args = append(args, "-") // prompt from stdin
	// Instructions and context go in once per session (or when they change); later turns send only the task.
	prompt, hash := composePrompt(req)
	res, err := runCLI(ctx, cliSpec{Name: "Codex", Bin: "codex", Args: args, Stdin: prompt, Dir: req.Directory, Parse: parseCodex, ID: req.ExecutionID, Req: req, Registry: e.registry}, env)
	res.ContextHash = hash
	return res, err
}

func parseCodex(line []byte, s *sink) {
	o, ok := parseObj(line)
	if !ok {
		return
	}
	switch o.str("type") {
	case "thread.started":
		s.session(o.str("thread_id"))
	case "item.started", "item.updated", "item.completed":
		done := o.str("type") == "item.completed"
		codexItem(o.obj("item"), done, s)
	case "turn.completed":
		u := o.obj("usage")
		s.InputTokens += u.num("input_tokens")
		s.CachedTokens += u.num("cached_input_tokens")
		s.OutputTokens += u.num("output_tokens") + u.num("reasoning_output_tokens")
	case "turn.failed":
		s.Failure = firstNonEmpty(o.obj("error").str("message"), "Codex turn failed.")
	case "error":
		// Streamed as a warning first; a turn.failed follows when it is fatal.
		if s.Failure == "" {
			s.Failure = o.str("message")
		}
	}
}

func codexItem(it jsonObj, done bool, s *sink) {
	id := it.str("id")
	st := ActivityRunning
	if done {
		st = ActivityDone
	}
	switch it.str("type") {
	case "agent_message":
		if done {
			s.message(it.str("text"))
		}
	case "command_execution":
		if done && (it.num("exit_code") != 0) {
			st = ActivityFailed
		}
		detail := it.str("command")
		if done && it.str("aggregated_output") != "" {
			detail += "\n" + it.str("aggregated_output")
		}
		s.activity(id, "Bash", "Run command", detail, st)
	case "file_change":
		var paths []string
		for _, c := range it.list("changes") {
			paths = append(paths, c.str("kind")+" "+c.str("path"))
		}
		if it.str("status") == "failed" {
			st = ActivityFailed
		}
		s.activity(id, "Edit", "Change files", strings.Join(paths, "\n"), st)
	case "mcp_tool_call":
		s.activity(id, it.str("tool"), it.str("server")+" · "+it.str("tool"), "", st)
	case "web_search":
		s.activity(id, "WebSearch", "Web search", it.str("query"), st)
	}
}

func firstNonEmpty(v ...string) string {
	for _, s := range v {
		if s != "" {
			return s
		}
	}
	return ""
}

// codexSandbox picks Codex's sandbox: read-only for drafts and read-only employees.
func codexSandbox(req ExecutionRequest) string {
	if req.ReadOnly || req.Purpose == "artifact" {
		return "read-only"
	}
	return "workspace-write"
}
