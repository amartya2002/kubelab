package api_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/psylog/relay/internal/executor"
)

// fakeCodex installs a `codex exec` stand-in that logs each call's args+stdin and replies with one JSONL turn.
// If a file named "fail" exists in logDir the turn fails after announcing its thread.
func fakeCodex(t *testing.T) (logDir string) {
	t.Helper()
	bin, logDir := t.TempDir(), t.TempDir()
	script := `#!/bin/sh
if [ "$1" = debug ]; then echo '{"models":[]}'; exit 0; fi
[ "$1" = exec ] || exit 0
n=$(ls "` + logDir + `" | grep -c '^call')
{ echo "ARGS: $*"; echo "STDIN:"; cat; } > "` + logDir + `/call$n"
echo '{"type":"thread.started","thread_id":"thr-1"}'
if [ -f "` + logDir + `/fail" ]; then
  echo '{"type":"turn.failed","error":{"message":"rate limited"}}'
  exit 1
fi
echo '{"type":"item.completed","item":{"id":"a","type":"agent_message","text":"done"}}'
echo '{"type":"turn.completed","usage":{"input_tokens":1000000,"cached_input_tokens":900000,"output_tokens":0}}'
`
	if err := os.WriteFile(filepath.Join(bin, "codex"), []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
	executor.ResetDiscovery()
	t.Cleanup(executor.ResetDiscovery)
	return logDir
}

func readCall(t *testing.T, dir string, n int) string {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(dir, "call"+string(rune('0'+n))))
	if err != nil {
		t.Fatalf("call %d not made: %v", n, err)
	}
	return string(b)
}

func (e *env) sendAndWait(w, conv, content string, want int) {
	e.t.Helper()
	e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/messages", map[string]any{"content": content}), 201)
	eventually(e.t, "run finishes", func() bool {
		items := e.do("GET", "/api/w/"+w+"/executions?conversationId="+conv, nil).Body["items"].([]any)
		done := 0
		for _, it := range items {
			if s := str(it.(map[string]any), "status"); s == "completed" || s == "failed" {
				done++
			}
		}
		return done == want
	})
}

func TestResumeModeSendsContextOnceAndKeepsSession(t *testing.T) {
	logDir := fakeCodex(t)
	e := newEnv(t)
	w := e.bootstrap()
	e.ok(e.do("PUT", "/api/settings", map[string]any{"sessionMode": "resume"}), 200)
	proj := str(e.create("/api/w/"+w+"/projects", map[string]any{"name": "Portal", "directory": os.TempDir()}), "id")
	maya := str(e.create("/api/w/"+w+"/employees", map[string]any{"name": "Maya", "role": "Engineer", "instructions": "STANDING-RULE"}), "id")
	conv := str(e.create("/api/w/"+w+"/conversations", map[string]any{"projectId": proj, "title": "T", "provider": "codex", "model": "gpt-5", "participantIds": []string{maya}}), "id")
	ctx := context.Background()

	// Turn 1 fails after the CLI announced its thread: the session must still be remembered.
	_ = os.WriteFile(filepath.Join(logDir, "fail"), nil, 0o644)
	e.sendAndWait(w, conv, "first", 1)
	sess, _ := e.db.R.ListConversationSessions(ctx, conv)
	if len(sess) != 1 || sess[0].ExternalID != "thr-1" {
		t.Fatalf("session lost after failure: %+v", sess)
	}
	_ = os.Remove(filepath.Join(logDir, "fail"))

	// Turn 2 resumes it. The block was never delivered successfully, so it is sent now.
	e.sendAndWait(w, conv, "second", 2)
	// Turn 3: already delivered -> task only.
	e.sendAndWait(w, conv, "third", 3)
	// Turn 4: employee instructions edited -> delivered once more.
	e.ok(e.do("PATCH", "/api/w/"+w+"/employees/"+maya, map[string]any{"instructions": "NEW-RULE"}), 200)
	e.sendAndWait(w, conv, "fourth", 4)
	e.sendAndWait(w, conv, "fifth", 5)

	c := []string{readCall(t, logDir, 0), readCall(t, logDir, 1), readCall(t, logDir, 2), readCall(t, logDir, 3), readCall(t, logDir, 4)}
	if !strings.Contains(c[0], "STANDING-RULE") || strings.Contains(c[0], "resume") {
		t.Fatalf("call 0:\n%s", c[0])
	}
	if !strings.Contains(c[1], "resume thr-1") || !strings.Contains(c[1], "STANDING-RULE") {
		t.Fatalf("call 1 must resume and (re)deliver the block:\n%s", c[1])
	}
	if !strings.Contains(c[2], "resume thr-1") || strings.Contains(c[2], "STANDING-RULE") || strings.Contains(c[2], "Maya") || !strings.HasSuffix(strings.TrimSpace(c[2]), "third") {
		t.Fatalf("call 2 must be the task only:\n%s", c[2])
	}
	if !strings.Contains(c[3], "NEW-RULE") || !strings.Contains(c[3], "Updated instructions") {
		t.Fatalf("call 3 must carry the changed instructions:\n%s", c[3])
	}
	if strings.Contains(c[4], "NEW-RULE") || !strings.HasSuffix(strings.TrimSpace(c[4]), "fifth") {
		t.Fatalf("call 4 must be the task only:\n%s", c[4])
	}

	// Cost: 900k of the 1M input tokens were cache reads, billed at 10%.
	usage := e.ok(e.do("GET", "/api/w/"+w+"/usage", nil), 200).Body
	tot, _ := usage["totals"].(map[string]any)
	cost, _ := tot["costMicros"].(float64)
	// per completed run (gpt-5 $1.25/M in): 100k*1.25 + 900k*1.25*0.1 = 125000+112500 = 237500 micros; 4 completed runs.
	if int64(cost) != 4*237500 {
		t.Fatalf("cost %v (usage %v)", cost, usage)
	}
}

func TestDraftDoesNotRepeatTranscriptWhenSessionHasIt(t *testing.T) {
	logDir := fakeCodex(t)
	e := newEnv(t)
	w := e.bootstrap()
	e.ok(e.do("PUT", "/api/settings", map[string]any{"sessionMode": "resume"}), 200)
	proj := str(e.create("/api/w/"+w+"/projects", map[string]any{"name": "Portal", "directory": os.TempDir()}), "id")
	maya := str(e.create("/api/w/"+w+"/employees", map[string]any{"name": "Maya", "role": "Engineer"}), "id")
	conv := str(e.create("/api/w/"+w+"/conversations", map[string]any{"projectId": proj, "title": "T", "provider": "codex", "participantIds": []string{maya}}), "id")
	// Before any real session exists the transcript is needed.
	e.sendAndWait(w, conv, "UNIQUE-USER-LINE", 1)
	e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/artifact-drafts", map[string]any{"template": "summary"}), 201)
	eventually(t, "draft done", func() bool {
		return len(e.do("GET", "/api/w/"+w+"/executions?conversationId="+conv, nil).Body["items"].([]any)) == 2 &&
			e.do("GET", "/api/w/"+w+"/executions?status=running", nil).Body["items"] != nil && func() bool {
			_, err := os.Stat(filepath.Join(logDir, "call1"))
			return err == nil
		}()
	})
	draft := readCall(t, logDir, 1)
	if !strings.Contains(draft, "resume thr-1") {
		t.Fatalf("draft must use the existing session:\n%s", draft)
	}
	if strings.Contains(draft, "UNIQUE-USER-LINE") || strings.Contains(draft, "Conversation so far") {
		t.Fatalf("draft re-sent the transcript the session already has:\n%s", draft)
	}
}

const fakeAppServerScript = `#!/usr/bin/env python3
import sys, json, os
log = open(os.environ["FAKE_LOG"], "a")
turn = 0
tot = [0, 0, 0]
def send(o): sys.stdout.write(json.dumps(o) + "\n"); sys.stdout.flush()
def recv():
    l = sys.stdin.readline()
    if not l: sys.exit(0)
    log.write(l); log.flush()
    return json.loads(l)
usage = [(100, 0, 10), (120, 100, 8), (50, 40, 2)]
while True:
    m = recv()
    meth, i = m.get("method"), m.get("id")
    if meth == "initialize": send({"id": i, "result": {}})
    elif meth == "thread/start": send({"id": i, "result": {"thread": {"id": "T1"}}})
    elif meth == "thread/resume": send({"id": i, "result": {}})
    elif meth == "thread/compact/start": send({"id": i, "result": {}})
    elif meth == "turn/start":
        turn += 1
        tid = "U%d" % turn
        send({"id": i, "result": {"turn": {"id": tid}}})
        send({"id": "srv%d" % turn, "method": "item/commandExecution/requestApproval", "params": {"threadId": "T1"}})
        recv()  # the client's answer to our request
        ui, uc, uo = usage[min(turn - 1, 2)]
        tot[0] += ui; tot[1] += uc; tot[2] += uo
        send({"method": "thread/tokenUsage/updated", "params": {"threadId": "T1", "turnId": tid, "tokenUsage": {
            "total": {"inputTokens": tot[0] + 5000, "cachedInputTokens": tot[1], "outputTokens": tot[2], "reasoningOutputTokens": 0, "totalTokens": 0},
            "last": {"inputTokens": ui, "cachedInputTokens": uc, "outputTokens": uo, "reasoningOutputTokens": 0, "totalTokens": 0}}}})
        send({"method": "item/agentMessage/delta", "params": {"delta": "answer %d" % turn}})
        send({"method": "turn/completed", "params": {"turn": {"id": tid}}})
`

func TestPersistentModeEndToEnd(t *testing.T) {
	bin, logFile := t.TempDir(), filepath.Join(t.TempDir(), "log")
	if err := os.WriteFile(filepath.Join(bin, "codex"), []byte(fakeAppServerScript), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("FAKE_LOG", logFile)
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
	executor.ResetDiscovery()
	t.Cleanup(executor.ResetDiscovery)
	e := newEnv(t) // default sessionMode is persistent
	w := e.bootstrap()
	proj := str(e.create("/api/w/"+w+"/projects", map[string]any{"name": "Portal", "directory": os.TempDir()}), "id")
	maya := str(e.create("/api/w/"+w+"/employees", map[string]any{"name": "Maya", "role": "Engineer", "instructions": "STANDING-RULE"}), "id")
	conv := str(e.create("/api/w/"+w+"/conversations", map[string]any{"projectId": proj, "title": "T", "provider": "codex", "model": "gpt-5", "participantIds": []string{maya}}), "id")
	e.sendAndWait(w, conv, "first question", 1)
	e.sendAndWait(w, conv, "second question", 2)
	raw, _ := os.ReadFile(logFile)
	log := string(raw)
	if strings.Count(log, `"method":"thread/start"`) != 1 || strings.Contains(log, "thread/resume") {
		t.Fatalf("expected one thread/start and no resume:\n%s", log)
	}
	if strings.Count(log, "STANDING-RULE") != 1 {
		t.Fatalf("standing instructions must be sent exactly once, got %d", strings.Count(log, "STANDING-RULE"))
	}
	if strings.Contains(log, `"decision":"accept"`) {
		t.Fatal("approval auto-accepted")
	}
	sess, _ := e.db.R.ListConversationSessions(context.Background(), conv)
	if len(sess) != 1 || sess[0].ExternalID != "T1" || sess[0].ContextHash == "" {
		t.Fatalf("session state not persisted: %+v", sess)
	}
	usage := e.ok(e.do("GET", "/api/w/"+w+"/usage", nil), 200).Body
	tot, _ := usage["totals"].(map[string]any)
	if in, _ := tot["inputTokens"].(float64); int(in) != 220 {
		t.Fatalf("tokens must be per-turn (100+120), got %v", tot)
	}
}

const fakeClaudeScript = `#!/usr/bin/env python3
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

func TestClaudePersistentModeEndToEnd(t *testing.T) {
	bin, logFile := t.TempDir(), filepath.Join(t.TempDir(), "log")
	if err := os.WriteFile(filepath.Join(bin, "claude"), []byte(fakeClaudeScript), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("FAKE_LOG", logFile)
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
	executor.ResetDiscovery()
	t.Cleanup(executor.ResetDiscovery)
	e := newEnv(t) // default sessionMode is persistent
	w := e.bootstrap()
	proj := str(e.create("/api/w/"+w+"/projects", map[string]any{"name": "Portal", "directory": os.TempDir()}), "id")
	maya := str(e.create("/api/w/"+w+"/employees", map[string]any{"name": "Maya", "role": "Engineer", "instructions": "STANDING-RULE"}), "id")
	conv := str(e.create("/api/w/"+w+"/conversations", map[string]any{"projectId": proj, "title": "T", "provider": "claude-code", "participantIds": []string{maya}}), "id")
	e.sendAndWait(w, conv, "first question", 1)
	e.sendAndWait(w, conv, "second question", 2)
	raw, _ := os.ReadFile(logFile)
	log := string(raw)
	if strings.Count(log, "SPAWN") != 1 || strings.Count(log, "USER ") != 2 || strings.Count(log, "STANDING-RULE") != 1 {
		t.Fatalf("one process, two task-only messages, instructions once:\n%s", log)
	}
	sess, _ := e.db.R.ListConversationSessions(context.Background(), conv)
	if len(sess) != 1 || sess[0].ExternalID != "S1" {
		t.Fatalf("session not persisted: %+v", sess)
	}
	// Closing the Relay session stops the live process.
	e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/sessions/"+sess[0].ID+"/close", map[string]any{}), 200)
}
