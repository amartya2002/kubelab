package executor

import (
	"context"
)

// ClaudeCodeExecutor runs the Claude Code CLI (`claude -p`) and maps its stream-json output to events.
type ClaudeCodeExecutor struct {
	registry   *ProcessRegistry
	persistent *ClaudeSessionManager
}

// NewClaudeCodeExecutor returns the adapter.
func NewClaudeCodeExecutor(registry ...*ProcessRegistry) *ClaudeCodeExecutor {
	var r *ProcessRegistry
	if len(registry) > 0 {
		r = registry[0]
	}
	return &ClaudeCodeExecutor{registry: r}
}

// NewClaudeCodeExecutorWithManager returns the adapter with persistent (long-lived process) sessions enabled.
func NewClaudeCodeExecutorWithManager(registry *ProcessRegistry, manager *ClaudeSessionManager) *ClaudeCodeExecutor {
	return &ClaudeCodeExecutor{registry: registry, persistent: manager}
}

// CloseSession stops the live process of one session.
func (e *ClaudeCodeExecutor) CloseSession(ctx context.Context, id string) error {
	if e.persistent == nil {
		return nil
	}
	return e.persistent.Close(ctx, id)
}

// CloseAll stops every live process.
func (e *ClaudeCodeExecutor) CloseAll(ctx context.Context) error {
	if e.persistent == nil {
		return nil
	}
	return e.persistent.CloseAll(ctx)
}

// Provider implements Executor.
func (*ClaudeCodeExecutor) Provider() string { return "claude-code" }

// Cancel implements Executor; context cancellation kills the process.
func (*ClaudeCodeExecutor) Cancel(context.Context, string) error { return nil }

// Start implements Executor.
func (e *ClaudeCodeExecutor) Start(ctx context.Context, req ExecutionRequest, env Env) (ExecutionResult, error) {
	compact := IsCompact(req.Prompt)
	if compact && e.persistent != nil {
		_ = e.persistent.Close(ctx, req.SessionKey) // free the session file; the next turn restarts with --resume
	}
	if req.SessionMode == "persistent" && e.persistent != nil && !compact {
		return e.persistent.Turn(ctx, req, env)
	}
	if compact {
		return runNativeCompact(ctx, "Claude Code", "claude", []string{"--resume", req.SessionID}, req, e.registry)
	}
	// The appended system prompt is identical on every turn while instructions and context are unchanged, so it
	// sits in the provider's prompt cache. The resumed conversation itself is never re-sent by Relay.
	args := []string{"-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
		"--permission-mode", claudeMode(req), "--append-system-prompt", buildPrompt(req)}
	if req.Model != "" {
		args = append(args, "--model", req.Model)
	}
	if req.Effort != "" {
		args = append(args, "--effort", req.Effort)
	}
	if req.SessionID != "" {
		args = append(args, "--resume", req.SessionID)
	}
	p := &claudeParser{blocks: map[int]string{}}
	return runCLI(ctx, cliSpec{Name: "Claude Code", Bin: "claude", Args: args, Stdin: req.Prompt, Dir: req.Directory, Parse: p.parse, ID: req.ExecutionID, Req: req, Registry: e.registry}, env)
}

type claudeParser struct {
	blocks   map[int]string // content block index -> "text" | "tool"
	streamed bool           // partial messages were seen; ignore full assistant text
}

func (p *claudeParser) parse(line []byte, s *sink) {
	o, ok := parseObj(line)
	if !ok {
		return
	}
	switch o.str("type") {
	case "system":
		s.session(o.str("session_id"))
	case "stream_event":
		p.streamEvent(o.obj("event"), s)
	case "assistant":
		for _, c := range o.obj("message").list("content") {
			switch c.str("type") {
			case "text":
				if !p.streamed {
					s.message(c.str("text"))
				}
			case "tool_use":
				in := c.obj("input")
				s.activity(c.str("id"), c.str("name"), c.str("name"), toolDetail(in), ActivityRunning)
			}
		}
	case "user":
		msg := o.obj("message")
		for _, c := range msg.list("content") {
			if c.str("type") != "tool_result" {
				continue
			}
			st := ActivityDone
			if b, _ := c["is_error"].(bool); b {
				st = ActivityFailed
			}
			s.activity(c.str("tool_use_id"), "", "", resultText(c["content"]), st)
		}
	case "result":
		u := o.obj("usage")
		s.InputTokens = u.num("input_tokens") + u.num("cache_creation_input_tokens") + u.num("cache_read_input_tokens")
		s.CachedTokens = u.num("cache_read_input_tokens")
		s.OutputTokens = u.num("output_tokens")
		if b, _ := o["is_error"].(bool); b {
			s.Failure = o.str("result")
			if s.Failure == "" {
				s.Failure = "Claude Code reported an error (" + o.str("subtype") + ")."
			}
		}
	}
}

func (p *claudeParser) streamEvent(e jsonObj, s *sink) {
	idx := e.num("index")
	switch e.str("type") {
	case "content_block_start":
		cb := e.obj("content_block")
		switch cb.str("type") {
		case "text":
			p.streamed = true
			p.blocks[idx] = "text"
			s.startMessage()
		case "tool_use":
			p.blocks[idx] = "tool"
			s.activity(cb.str("id"), cb.str("name"), cb.str("name"), "", ActivityRunning)
		}
	case "content_block_delta":
		if d := e.obj("delta"); d.str("type") == "text_delta" {
			s.delta(d.str("text"))
		}
	case "content_block_stop":
		if p.blocks[idx] == "text" {
			s.endMessage()
		}
		delete(p.blocks, idx)
	}
}

// resultText flattens a tool_result content value (string or list of text blocks).
func resultText(v any) string {
	switch t := v.(type) {
	case string:
		return t
	case []any:
		var out string
		for _, it := range t {
			if m, ok := it.(map[string]any); ok {
				if s, ok := m["text"].(string); ok {
					out += s
				}
			}
		}
		return out
	}
	return ""
}

// claudeMode picks Claude Code's permission mode: read-only planning for drafts and read-only employees.
func claudeMode(req ExecutionRequest) string {
	if req.ReadOnly || req.Purpose == "artifact" {
		return "plan"
	}
	return "acceptEdits"
}
