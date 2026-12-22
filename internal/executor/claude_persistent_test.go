package executor

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

const fakeClaudeStream = `#!/usr/bin/env python3
import sys, json, os, time
log = open(os.environ["FAKE_LOG"], "a")
log.write("SPAWN " + json.dumps(sys.argv[1:]) + "\n"); log.flush()
n = 0
for line in sys.stdin:
    m = json.loads(line)
    text = m["message"]["content"]
    log.write("USER " + text + "\n"); log.flush()
    if text == "die": sys.exit(3)
    if text == "slow": time.sleep(60)
    n += 1
    print(json.dumps({"type": "system", "subtype": "init", "session_id": "S1"}), flush=True)
    print(json.dumps({"type": "stream_event", "event": {"type": "content_block_start", "index": 0, "content_block": {"type": "text"}}}), flush=True)
    print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": "reply %d" % n}}}), flush=True)
    print(json.dumps({"type": "stream_event", "event": {"type": "content_block_stop", "index": 0}}), flush=True)
    print(json.dumps({"type": "result", "is_error": False, "session_id": "S1", "usage": {"input_tokens": 2, "cache_creation_input_tokens": 10, "cache_read_input_tokens": 90, "output_tokens": 4}}), flush=True)
`

func fakeClaudePersistent(t *testing.T) (lines func() []string) {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "claude"), []byte(fakeClaudeStream), 0o755); err != nil {
		t.Fatal(err)
	}
	logFile := filepath.Join(t.TempDir(), "log")
	t.Setenv("FAKE_LOG", logFile)
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	return func() []string {
		b, _ := os.ReadFile(logFile)
		return strings.Split(strings.TrimSpace(string(b)), "\n")
	}
}

func count(lines []string, prefix string) (n int) {
	for _, l := range lines {
		if strings.HasPrefix(l, prefix) {
			n++
		}
	}
	return
}

func TestClaudePersistentKeepsOneProcess(t *testing.T) {
	lines := fakeClaudePersistent(t)
	mgr := NewClaudeSessionManager(NewProcessRegistry())
	defer func() { _ = mgr.CloseAll(context.Background()) }()
	x := NewClaudeCodeExecutorWithManager(nil, mgr)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	r := richReq(t)
	r.SessionMode, r.SessionKey = "persistent", "k1"

	o := &obs{}
	res, err := x.Start(ctx, r, o)
	if err != nil || res.Summary != "reply 1" || res.ExternalID != "S1" || res.CachedInputTokens != 90 || res.InputTokens != 102 || len(o.ids) != 1 {
		t.Fatalf("turn 1 %+v err %v ids %v", res, err, o.ids)
	}
	r.SessionID, r.Prompt = "S1", "second"
	res, err = x.Start(ctx, r, &obs{})
	if err != nil || res.Summary != "reply 2" {
		t.Fatalf("turn 2 %+v %v", res, err)
	}
	l := lines()
	if count(l, "SPAWN") != 1 || count(l, "USER") != 2 {
		t.Fatalf("one process, two messages expected: %v", l)
	}
	if !strings.Contains(l[0], `"--input-format", "stream-json"`) || !strings.Contains(l[0], "BIG-ATTACHMENT-BODY") || strings.Contains(l[0], "--resume") {
		t.Fatalf("spawn args: %s", l[0])
	}
	if l[1] != "USER do it" || l[2] != "USER second" {
		t.Fatalf("user lines must be the task only: %v", l[1:])
	}

	// Changed attachment -> process restarts from the saved session; the conversation is not re-sent.
	r.Attachments[0].Content = "CHANGED-BODY"
	r.Prompt = "third"
	if _, err := x.Start(ctx, r, &obs{}); err != nil {
		t.Fatal(err)
	}
	l = lines()
	if count(l, "SPAWN") != 2 || !strings.Contains(strings.Join(l, "\n"), `"--resume", "S1"`) || !strings.Contains(strings.Join(l, "\n"), "CHANGED-BODY") {
		t.Fatalf("expected a --resume respawn with new context: %v", l)
	}
	if l[len(l)-1] != "USER third" {
		t.Fatalf("last line %q", l[len(l)-1])
	}
	// Close stops the process; the next turn starts a new one that resumes.
	if err := x.CloseSession(ctx, "k1"); err != nil {
		t.Fatal(err)
	}
	r.Prompt = "fourth"
	if _, err := x.Start(ctx, r, &obs{}); err != nil || count(lines(), "SPAWN") != 3 {
		t.Fatalf("respawn after close: %v %v", err, lines())
	}
}

func TestClaudePersistentCancelAndCrash(t *testing.T) {
	lines := fakeClaudePersistent(t)
	mgr := NewClaudeSessionManager(nil)
	defer func() { _ = mgr.CloseAll(context.Background()) }()
	x := NewClaudeCodeExecutorWithManager(nil, mgr)
	r := richReq(t)
	r.SessionMode, r.SessionKey, r.SessionID = "persistent", "k2", "S1"

	// Cancel mid-turn: returns promptly with the context error and kills the process.
	cctx, cancel := context.WithTimeout(context.Background(), 400*time.Millisecond)
	defer cancel()
	r.Prompt = "slow"
	start := time.Now()
	if _, err := x.Start(cctx, r, &obs{}); err == nil || cctx.Err() == nil || time.Since(start) > 5*time.Second {
		t.Fatalf("cancel: err=%v after %v", err, time.Since(start))
	}
	// Next turn works on a fresh process.
	r.Prompt = "after cancel"
	if res, err := x.Start(context.Background(), r, &obs{}); err != nil || res.Summary != "reply 1" {
		t.Fatalf("after cancel: %+v %v", res, err)
	}
	// Process dies mid-turn: clear retryable error, and the following turn recovers.
	r.Prompt = "die"
	_, err := x.Start(context.Background(), r, &obs{})
	if ee, ok := err.(*ExecutionError); !ok || !ee.Retryable {
		t.Fatalf("crash must be a retryable ExecutionError, got %v", err)
	}
	r.Prompt = "recovered"
	if res, err := x.Start(context.Background(), r, &obs{}); err != nil || res.Summary != "reply 1" {
		t.Fatalf("recover: %+v %v", res, err)
	}
	if n := count(lines(), "SPAWN"); n != 3 {
		t.Fatalf("spawns %d", n)
	}
}

func TestClaudePersistentCompactReleasesProcess(t *testing.T) {
	lines := fakeClaudePersistent(t)
	mgr := NewClaudeSessionManager(nil)
	defer func() { _ = mgr.CloseAll(context.Background()) }()
	x := NewClaudeCodeExecutorWithManager(nil, mgr)
	r := richReq(t)
	r.SessionMode, r.SessionKey = "persistent", "k3"
	if _, err := x.Start(context.Background(), r, &obs{}); err != nil {
		t.Fatal(err)
	}
	r.SessionID, r.Prompt = "S1", "/compact"
	// The fake claude treats the native compact call like any run (reads stdin, prints a result); it only matters
	// that the live process is stopped first and "/compact" is not sent as a chat message.
	_, _ = x.Start(context.Background(), r, &obs{})
	for _, l := range lines() {
		if l == "USER /compact" {
			t.Fatal("/compact must not be sent as a chat message")
		}
	}
	mgr.mu.Lock()
	defer mgr.mu.Unlock()
	if len(mgr.sessions) != 0 {
		t.Fatal("live process must be released before compacting")
	}
}
