package executor

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"
)

// ClaudeSessionManager keeps one long-lived `claude -p --input-format stream-json` process per Relay provider
// session, so a turn is one JSON line on stdin instead of a new process that reloads the session from disk.
// Turns are serialized per session. The process is started with --resume once the session has an ID, so a
// restart (or a changed model, effort, permission mode, instructions or context) continues the same conversation.
type ClaudeSessionManager struct {
	registry *ProcessRegistry
	mu       sync.Mutex
	sessions map[string]*claudeSession
}

type claudeSession struct {
	mu     sync.Mutex // serializes turns
	cmd    *exec.Cmd
	stdin  io.WriteCloser
	stdout *bufio.Reader
	stderr *tailBuffer
	fp     string // fingerprint of the settings the process was started with
	done   chan struct{}
}

// NewClaudeSessionManager returns an empty manager.
func NewClaudeSessionManager(registry *ProcessRegistry) *ClaudeSessionManager {
	return &ClaudeSessionManager{registry: registry, sessions: map[string]*claudeSession{}}
}

// claudeArgs are the flags for a persistent process. Everything here is fixed for the process lifetime, so
// claudeFingerprint covers all of it.
func claudeArgs(req ExecutionRequest) []string {
	args := []string{"-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
		"--permission-mode", claudeMode(req), "--append-system-prompt", buildPrompt(req)}
	if req.Model != "" {
		args = append(args, "--model", req.Model)
	}
	if req.Effort != "" {
		args = append(args, "--effort", req.Effort)
	}
	return args
}

func claudeFingerprint(req ExecutionRequest) string {
	sum := sha256.Sum256([]byte(strings.Join(claudeArgs(req), "\x00") + "\x00" + req.Directory))
	return hex.EncodeToString(sum[:8])
}

func (m *ClaudeSessionManager) key(req ExecutionRequest) string {
	if req.SessionKey != "" {
		return req.SessionKey
	}
	return req.ExecutionID
}

// get returns the live process for the session, starting (or restarting) it when needed.
func (m *ClaudeSessionManager) get(req ExecutionRequest) (*claudeSession, error) {
	key, fp := m.key(req), claudeFingerprint(req)
	m.mu.Lock()
	defer m.mu.Unlock()
	if s := m.sessions[key]; s != nil {
		if s.alive() && s.fp == fp {
			return s, nil
		}
		m.dropLocked(key, s) // exited, or its settings changed: start again from the saved session
	}
	bin, err := exec.LookPath("claude")
	if err != nil {
		return nil, &ExecutionError{Reason: `Claude Code CLI "claude" was not found on PATH. Install it and sign in, then retry.`, Retryable: true}
	}
	if req.Directory == "" {
		return nil, &ExecutionError{Reason: "No working folder is available for Claude Code. Choose a project directory in the project settings."}
	}
	if st, err := os.Stat(req.Directory); err != nil || !st.IsDir() {
		return nil, &ExecutionError{Reason: fmt.Sprintf("Project directory %q does not exist or is not a directory.", req.Directory)}
	}
	args := claudeArgs(req)
	if req.SessionID != "" {
		args = append(args, "--resume", req.SessionID)
	}
	// The process outlives any single turn, so it is not tied to the turn's context.
	cmd := exec.CommandContext(context.Background(), bin, args...)
	cmd.Dir = req.Directory
	cmd.WaitDelay = 3 * time.Second
	in, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	stderr := &tailBuffer{}
	cmd.Stderr = stderr
	if err := cmd.Start(); err != nil {
		return nil, &ExecutionError{Reason: fmt.Sprintf("Could not start Claude Code: %v", err), Retryable: true}
	}
	s := &claudeSession{cmd: cmd, stdin: in, stdout: bufio.NewReaderSize(out, 64*1024), stderr: stderr, fp: fp, done: make(chan struct{})}
	go func() { _ = cmd.Wait(); close(s.done) }()
	if m.registry != nil {
		m.registry.track(key, cmd, req, "claude", args)
	}
	m.sessions[key] = s
	return s, nil
}

func (s *claudeSession) alive() bool {
	select {
	case <-s.done:
		return false
	default:
		return true
	}
}

func (s *claudeSession) kill() {
	_ = s.stdin.Close()
	if s.cmd.Process != nil {
		_ = s.cmd.Process.Kill()
	}
}

func (m *ClaudeSessionManager) dropLocked(key string, s *claudeSession) {
	delete(m.sessions, key)
	s.kill()
	if m.registry != nil {
		m.registry.untrack(key)
	}
}

func (m *ClaudeSessionManager) drop(key string, s *claudeSession) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.sessions[key] == s {
		m.dropLocked(key, s)
	}
}

// Close stops the process of one Relay provider session (the saved Claude session is kept).
func (m *ClaudeSessionManager) Close(_ context.Context, id string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if s := m.sessions[id]; s != nil {
		m.dropLocked(id, s)
	}
	return nil
}

// CloseAll stops every process.
func (m *ClaudeSessionManager) CloseAll(_ context.Context) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for id, s := range m.sessions {
		m.dropLocked(id, s)
	}
	return nil
}

// Turn sends one user message to the session's process and streams its events until the turn's result.
func (m *ClaudeSessionManager) Turn(ctx context.Context, req ExecutionRequest, env Env) (ExecutionResult, error) {
	s, err := m.get(req)
	if err != nil {
		return ExecutionResult{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	key := m.key(req)

	line, _ := json.Marshal(map[string]any{"type": "user", "message": map[string]any{"role": "user", "content": req.Prompt}})
	if _, err := s.stdin.Write(append(line, '\n')); err != nil {
		m.drop(key, s)
		return ExecutionResult{}, &ExecutionError{Reason: "Claude Code session is not running: " + err.Error(), Retryable: true}
	}
	// Cancelling a turn stops the process; the next turn restarts it with --resume.
	turnDone := make(chan struct{})
	defer close(turnDone)
	go func() {
		select {
		case <-ctx.Done():
			s.kill()
		case <-turnDone:
		}
	}()

	p := &claudeParser{blocks: map[int]string{}}
	sk := newSink(ctx, env)
	for {
		raw, err := s.stdout.ReadBytes('\n')
		if len(raw) > 0 {
			l := strings.TrimSpace(string(raw))
			if len(l) > 0 && l[0] == '{' {
				p.parse([]byte(l), sk)
				if sk.err != nil {
					m.drop(key, s)
					sk.endMessage()
					return ExecutionResult{}, sk.err
				}
				if o, ok := parseObj([]byte(l)); ok && o.str("type") == "result" {
					break
				}
				continue
			}
		}
		if err != nil {
			m.drop(key, s)
			sk.endMessage()
			if cerr := ctx.Err(); cerr != nil {
				return ExecutionResult{}, cerr
			}
			reason := "Claude Code exited unexpectedly"
			if !errors.Is(err, io.EOF) {
				reason += ": " + err.Error()
			}
			if t := s.stderr.String(); t != "" {
				reason += ": " + t
			}
			return ExecutionResult{}, &ExecutionError{Reason: reason, Retryable: true}
		}
	}
	sk.endMessage()
	if err := ctx.Err(); err != nil {
		m.drop(key, s)
		return ExecutionResult{}, err
	}
	if sk.Failure != "" {
		return ExecutionResult{}, providerFailure(sk.Failure)
	}
	return ExecutionResult{Summary: strings.TrimSpace(sk.Summary.String()), InputTokens: sk.InputTokens, CachedInputTokens: sk.CachedTokens,
		OutputTokens: sk.OutputTokens, ExternalID: sk.ExternalID}, nil
}
