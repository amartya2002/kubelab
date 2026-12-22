package executor

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os/exec"
	"strings"
	"sync"
)

// CodexSessionManager owns one app-server process per durable Relay provider session.
// Turns are serialized per session because Codex permits one active turn per thread.
type CodexSessionManager struct {
	registry *ProcessRegistry
	mu       sync.Mutex
	sessions map[string]*codexSession
}

type codexSession struct {
	mu     sync.Mutex
	cmd    *exec.Cmd
	stdin  io.WriteCloser
	stdout *bufio.Reader
	thread string
	loaded bool // thread is loaded in this app-server process
	next   int
}

func NewCodexSessionManager(registry *ProcessRegistry) *CodexSessionManager {
	return &CodexSessionManager{registry: registry, sessions: map[string]*codexSession{}}
}

func (m *CodexSessionManager) get(ctx context.Context, req ExecutionRequest) (*codexSession, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	key := req.SessionKey
	if key == "" {
		key = req.SessionID
	}
	if s := m.sessions[key]; s != nil {
		if s.cmd.ProcessState == nil {
			return s, nil
		}
		delete(m.sessions, key)
	}
	bin, err := exec.LookPath("codex")
	if err != nil {
		return nil, &ExecutionError{Reason: "Codex CLI was not found on PATH. Install it and sign in, then retry.", Retryable: true}
	}
	// Runtime lifetime is session-scoped, not turn-scoped. Turn cancellation must not kill it.
	cmd := exec.CommandContext(context.Background(), bin, "app-server")
	cmd.Dir = req.Directory
	in, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	if err := cmd.Start(); err != nil {
		return nil, &ExecutionError{Reason: fmt.Sprintf("Could not start Codex app-server: %v", err), Retryable: true}
	}
	s := &codexSession{cmd: cmd, stdin: in, stdout: bufio.NewReader(out)}
	s.thread = req.SessionID
	if m.registry != nil {
		m.registry.track(key, cmd, req, "codex", []string{"app-server"})
	}
	if _, err := s.call(ctx, "initialize", map[string]any{"clientInfo": map[string]any{"name": "relay", "title": "Relay", "version": "dev"}}); err != nil {
		_ = cmd.Process.Kill()
		return nil, err
	}
	if err := s.notify(map[string]any{"method": "initialized"}); err != nil {
		_ = cmd.Process.Kill()
		return nil, err
	}
	m.sessions[key] = s
	return s, nil
}

func (m *CodexSessionManager) Close(ctx context.Context, id string) error {
	m.mu.Lock()
	s := m.sessions[id]
	delete(m.sessions, id)
	m.mu.Unlock()
	if s == nil {
		return nil
	}
	if m.registry != nil {
		return m.registry.Terminate(ctx, id)
	}
	return s.cmd.Process.Kill()
}

func (m *CodexSessionManager) CloseAll(ctx context.Context) error {
	m.mu.Lock()
	type managed struct {
		id string
		s  *codexSession
	}
	sessions := make([]managed, 0, len(m.sessions))
	for id, s := range m.sessions {
		delete(m.sessions, id)
		sessions = append(sessions, managed{id: id, s: s})
	}
	m.mu.Unlock()
	for _, session := range sessions {
		if m.registry != nil {
			if err := m.registry.Terminate(ctx, session.id); err != nil {
				_ = session.s.cmd.Process.Kill()
			}
		} else if err := session.s.cmd.Process.Kill(); err != nil {
			return err
		}
	}
	return nil
}

// codexSandboxPolicy is the per-turn sandbox in app-server form (mirrors codexSandbox for `codex exec -s`).
func codexSandboxPolicy(req ExecutionRequest) map[string]any {
	if codexSandbox(req) == "read-only" {
		return map[string]any{"type": "readOnly"}
	}
	return map[string]any{"type": "workspaceWrite"}
}

// threadParams are the settings shared by thread/start and thread/resume. approvalPolicy "never" matches
// `codex exec`: work stays inside the sandbox and nothing waits for an approval nobody can answer.
func threadParams(req ExecutionRequest) map[string]any {
	p := map[string]any{"cwd": req.Directory, "sandbox": codexSandbox(req), "approvalPolicy": "never"}
	if req.Model != "" {
		p["model"] = req.Model
	}
	if req.Effort != "" {
		p["config"] = map[string]any{"model_reasoning_effort": req.Effort}
	}
	return p
}

// usageTotals is the cumulative token usage of a Codex thread.
type usageTotals struct{ in, cached, out int }

func parseUsage(m map[string]any) usageTotals {
	n := func(k string) int { f, _ := m[k].(float64); return int(f) }
	return usageTotals{in: n("inputTokens"), cached: n("cachedInputTokens"), out: n("outputTokens") + n("reasoningOutputTokens")}
}

func (m *CodexSessionManager) Turn(ctx context.Context, req ExecutionRequest, env Env) (ExecutionResult, error) {
	s, err := m.get(ctx, req)
	if err != nil {
		return ExecutionResult{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	hash := contextHash(req)
	sentHash := "" // set when this run delivers the instructions/context block
	text := req.Prompt
	switch {
	case s.thread == "":
		// First turn: the block goes in once as developer instructions, not into every user message.
		params := threadParams(req)
		params["developerInstructions"] = buildPrompt(req)
		result, err := s.call(ctx, "thread/start", params)
		if err != nil {
			return ExecutionResult{}, err
		}
		s.thread = stringValue(result, "thread", "id")
		s.loaded = true
		sentHash = hash
		notifySession(ctx, env, s.thread)
	case !s.loaded:
		// The process is new (restart) but the thread exists on disk: load it once and restore its instructions.
		params := threadParams(req)
		params["threadId"] = s.thread
		params["developerInstructions"] = buildPrompt(req)
		if _, err := s.call(ctx, "thread/resume", params); err != nil {
			return ExecutionResult{}, err
		}
		s.loaded = true
		sentHash = hash
	case req.SentContextHash != hash:
		// Live thread whose instructions or context changed: send the new block once, with this task.
		text = "Updated instructions and context (supersedes anything earlier):\n\n" + buildPrompt(req) + "\n\nTask:\n" + req.Prompt
		sentHash = hash
	}
	if IsCompact(req.Prompt) {
		if _, err := s.call(ctx, "thread/compact/start", map[string]any{"threadId": s.thread}); err != nil {
			return ExecutionResult{}, err
		}
		key := "codex-app-server"
		if err := env.Emit(ctx, MessageStart{Key: key}); err != nil {
			return ExecutionResult{}, err
		}
		_ = env.Emit(ctx, MessageDelta{Key: key, Text: "Codex context compacted."})
		_ = env.Emit(ctx, MessageEnd{Key: key})
		return ExecutionResult{Summary: "Codex context compacted.", ExternalID: s.thread, ContextHash: sentHash}, nil
	}
	turn := map[string]any{"threadId": s.thread, "input": []map[string]any{{"type": "text", "text": text}},
		"approvalPolicy": "never", "sandboxPolicy": codexSandboxPolicy(req)}
	if req.Model != "" {
		turn["model"] = req.Model
	}
	if req.Effort != "" {
		turn["effort"] = req.Effort
	}
	s.next++
	start, err := s.call(ctx, "turn/start", turn)
	if err != nil {
		return ExecutionResult{}, err
	}
	turnID := stringValue(start, "turn", "id")
	interrupt := make(chan struct{})
	go func() {
		select {
		case <-ctx.Done():
			_ = s.write(map[string]any{"id": fmt.Sprintf("interrupt-%d", s.next), "method": "turn/interrupt", "params": map[string]any{"threadId": s.thread, "turnId": turnID}})
		case <-interrupt:
		}
	}()
	defer close(interrupt)
	key := "codex-app-server"
	if err := env.Emit(ctx, MessageStart{Key: key}); err != nil {
		return ExecutionResult{}, err
	}
	var summary strings.Builder
	var failure string
	var first, last usageTotals
	var seen bool
	for {
		msg, err := s.read(ctx)
		if err != nil {
			return ExecutionResult{}, err
		}
		method, _ := msg["method"].(string)
		if method == "" {
			continue
		}
		params, _ := msg["params"].(map[string]any)
		if id, isRequest := msg["id"]; isRequest {
			// A request from the server. Never approve on the user's behalf: decline approvals, reject the rest.
			if strings.Contains(method, "equestApproval") {
				_ = s.respond(id, map[string]any{"decision": "decline"})
			} else {
				_ = s.write(map[string]any{"id": id, "error": map[string]any{"code": -32601, "message": "Relay does not support " + method}})
			}
			continue
		}
		switch method {
		case "item/agentMessage/delta":
			if t, _ := params["delta"].(string); t != "" {
				summary.WriteString(t)
				if err := env.Emit(ctx, MessageDelta{Key: key, Text: t}); err != nil {
					return ExecutionResult{}, err
				}
			}
		case "item/started", "item/completed":
			emitCodexActivity(ctx, env, method, params)
		case "thread/tokenUsage/updated":
			tu, _ := params["tokenUsage"].(map[string]any)
			total, _ := tu["total"].(map[string]any)
			lastCall, _ := tu["last"].(map[string]any)
			cur := parseUsage(total)
			if !seen {
				// Cumulative totals include earlier turns; the first update's total minus its own call is the baseline.
				lc := parseUsage(lastCall)
				first = usageTotals{in: cur.in - lc.in, cached: cur.cached - lc.cached, out: cur.out - lc.out}
				seen = true
			}
			last = cur
		case "turn/completed":
			if id := stringValue(params, "turn", "id"); id == "" || id == turnID {
				if msg := stringValue(params, "turn", "error", "message"); msg != "" {
					failure = msg
				}
				if failure != "" {
					return ExecutionResult{ExternalID: s.thread}, providerFailure(failure)
				}
				_ = env.Emit(ctx, MessageEnd{Key: key})
				res := ExecutionResult{Summary: strings.TrimSpace(summary.String()), ExternalID: s.thread, ContextHash: sentHash}
				if seen {
					res.InputTokens, res.CachedInputTokens, res.OutputTokens = last.in-first.in, last.cached-first.cached, last.out-first.out
				}
				if res.Summary == "" {
					res.Summary = "Codex turn completed."
				}
				return res, nil
			}
		}
	}
}

func (s *codexSession) call(ctx context.Context, method string, params map[string]any) (map[string]any, error) {
	s.next++
	id := s.next
	if err := s.write(map[string]any{"id": id, "method": method, "params": params}); err != nil {
		return nil, err
	}
	for {
		msg, err := s.read(ctx)
		if err != nil {
			return nil, err
		}
		if fmt.Sprint(msg["id"]) != fmt.Sprint(id) {
			continue
		}
		if e, ok := msg["error"]; ok {
			return nil, fmt.Errorf("Codex app-server %s failed: %v", method, e)
		}
		result, _ := msg["result"].(map[string]any)
		return result, nil
	}
}

func (s *codexSession) notify(params map[string]any) error { return s.write(params) }
func (s *codexSession) respond(id any, result map[string]any) error {
	return s.write(map[string]any{"id": id, "result": result})
}
func (s *codexSession) write(v map[string]any) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintf(s.stdin, "%s\n", b)
	return err
}
func (s *codexSession) read(ctx context.Context) (map[string]any, error) {
	type result struct {
		v   map[string]any
		err error
	}
	ch := make(chan result, 1)
	go func() {
		line, err := s.stdout.ReadBytes('\n')
		if err != nil {
			ch <- result{err: err}
			return
		}
		var v map[string]any
		ch <- result{v: v, err: json.Unmarshal(line, &v)}
	}()
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case r := <-ch:
		return r.v, r.err
	}
}
func stringValue(v map[string]any, path ...string) string {
	var x any = v
	for _, p := range path {
		m, ok := x.(map[string]any)
		if !ok {
			return ""
		}
		x = m[p]
	}
	s, _ := x.(string)
	return s
}
func emitCodexActivity(ctx context.Context, env Env, method string, p map[string]any) {
	item, _ := p["item"].(map[string]any)
	typ, _ := item["type"].(string)
	if typ == "agent_message" || typ == "agentMessage" || typ == "userMessage" {
		return // the message itself is streamed; the user's own message is already in the conversation
	}
	id, _ := item["id"].(string)
	title := typ
	if title == "command_execution" {
		title = "Run command"
	}
	_ = env.Emit(ctx, Activity{Key: id, Tool: typ, Title: title, Status: ActivityDone})
	_ = method
}
