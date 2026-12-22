package executor

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

const fakeAppServer = `#!/usr/bin/env python3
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

func fakeCodexAppServer(t *testing.T) (log func() []map[string]any) {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "codex"), []byte(fakeAppServer), 0o755); err != nil {
		t.Fatal(err)
	}
	logFile := filepath.Join(t.TempDir(), "log")
	t.Setenv("FAKE_LOG", logFile)
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	return func() []map[string]any {
		b, _ := os.ReadFile(logFile)
		var out []map[string]any
		for _, l := range strings.Split(strings.TrimSpace(string(b)), "\n") {
			var m map[string]any
			if json.Unmarshal([]byte(l), &m) == nil {
				out = append(out, m)
			}
		}
		return out
	}
}

func methodsOf(l []map[string]any, method string) []map[string]any {
	var out []map[string]any
	for _, m := range l {
		if m["method"] == method {
			out = append(out, m["params"].(map[string]any))
		}
	}
	return out
}

func turnText(p map[string]any) string {
	return p["input"].([]any)[0].(map[string]any)["text"].(string)
}

func TestCodexPersistentIsAsCheapAsNative(t *testing.T) {
	log := fakeCodexAppServer(t)
	mgr := NewCodexSessionManager(nil)
	defer func() { _ = mgr.CloseAll(context.Background()) }()
	x := NewCodexExecutorWithManager(nil, mgr)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	r := richReq(t)
	r.SessionMode, r.SessionKey, r.Effort, r.Model = "persistent", "rs1", "high", "gpt-5"
	o := &obs{}
	res1, err := x.Start(ctx, r, o)
	if err != nil {
		t.Fatal(err)
	}
	if res1.ExternalID != "T1" || res1.ContextHash == "" || res1.Summary != "answer 1" || len(o.ids) != 1 {
		t.Fatalf("turn 1 %+v ids %v", res1, o.ids)
	}
	// Token usage is this turn only (cumulative baseline removed), with the cached share.
	if res1.InputTokens != 100 || res1.OutputTokens != 10 || res1.CachedInputTokens != 0 {
		t.Fatalf("turn 1 usage %+v", res1)
	}

	r.SessionID, r.SentContextHash, r.Prompt = "T1", res1.ContextHash, "second task"
	res2, err := x.Start(ctx, r, &obs{})
	if err != nil {
		t.Fatal(err)
	}
	if res2.ContextHash != "" || res2.InputTokens != 120 || res2.CachedInputTokens != 100 || res2.OutputTokens != 8 {
		t.Fatalf("turn 2 %+v", res2)
	}

	// Changed attachment: delivered once, as an update with that turn's task.
	r.Attachments[0].Content = "NEW-BODY"
	r.SentContextHash, r.Prompt = res1.ContextHash, "third task"
	res3, err := x.Start(ctx, r, &obs{})
	if err != nil || res3.ContextHash == "" || res3.ContextHash == res1.ContextHash {
		t.Fatalf("turn 3 %+v %v", res3, err)
	}

	l := log()
	starts := methodsOf(l, "thread/start")
	if len(starts) != 1 || len(methodsOf(l, "thread/resume")) != 0 {
		t.Fatalf("expected one thread/start and no per-turn resume, got %d / %d", len(starts), len(methodsOf(l, "thread/resume")))
	}
	di, _ := starts[0]["developerInstructions"].(string)
	if !strings.Contains(di, "BIG-ATTACHMENT-BODY") || !strings.Contains(di, "Use Postgres") || !strings.Contains(di, "Be terse.") {
		t.Fatalf("instructions/context missing at thread start: %q", di)
	}
	if starts[0]["sandbox"] != "workspace-write" || starts[0]["approvalPolicy"] != "never" || starts[0]["model"] != "gpt-5" {
		t.Fatalf("thread settings %v", starts[0])
	}
	if cfg, _ := starts[0]["config"].(map[string]any); cfg["model_reasoning_effort"] != "high" {
		t.Fatalf("effort not applied: %v", starts[0]["config"])
	}
	turns := methodsOf(l, "turn/start")
	if len(turns) != 3 {
		t.Fatalf("turns %d", len(turns))
	}
	if turnText(turns[0]) != "do it" || turnText(turns[1]) != "second task" {
		t.Fatalf("user messages must be the task only: %q / %q", turnText(turns[0]), turnText(turns[1]))
	}
	if t3 := turnText(turns[2]); !strings.Contains(t3, "NEW-BODY") || !strings.Contains(t3, "Updated instructions") || !strings.HasSuffix(t3, "third task") {
		t.Fatalf("turn 3 must carry the updated context: %q", t3)
	}
	if sp, _ := turns[0]["sandboxPolicy"].(map[string]any); sp["type"] != "workspaceWrite" || turns[0]["approvalPolicy"] != "never" {
		t.Fatalf("turn sandbox %v", turns[0])
	}
	// Server approval requests are declined, never accepted.
	var declined int
	for _, m := range l {
		if res, ok := m["result"].(map[string]any); ok {
			if res["decision"] == "accept" {
				t.Fatal("approval must never be auto-accepted")
			}
			if res["decision"] == "decline" {
				declined++
			}
		}
	}
	if declined != 3 {
		t.Fatalf("declined %d approvals, want 3", declined)
	}
}

func TestCodexPersistentReadOnlyAndRestart(t *testing.T) {
	log := fakeCodexAppServer(t)
	mgr := NewCodexSessionManager(nil)
	defer func() { _ = mgr.CloseAll(context.Background()) }()
	x := NewCodexExecutorWithManager(nil, mgr)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	// A thread that exists from an earlier Relay run: new process, so it is resumed once with its instructions restored.
	r := richReq(t)
	r.SessionMode, r.SessionKey, r.SessionID, r.ReadOnly = "persistent", "rs2", "OLD", true
	h := contextHash(r)
	r.SentContextHash = h
	res, err := x.Start(ctx, r, &obs{})
	if err != nil {
		t.Fatal(err)
	}
	l := log()
	resume := methodsOf(l, "thread/resume")
	if len(methodsOf(l, "thread/start")) != 0 || len(resume) != 1 || resume[0]["threadId"] != "OLD" || resume[0]["sandbox"] != "read-only" {
		t.Fatalf("resume %v", resume)
	}
	if res.ExternalID != "OLD" || !strings.Contains(turnText(methodsOf(l, "turn/start")[0]), "do it") {
		t.Fatalf("res %+v", res)
	}
	if sp, _ := methodsOf(l, "turn/start")[0]["sandboxPolicy"].(map[string]any); sp["type"] != "readOnly" {
		t.Fatalf("read-only employee must stay read-only: %v", sp)
	}
	// Second turn on the live process: no further resume.
	r.Prompt = "again"
	if _, err := x.Start(ctx, r, &obs{}); err != nil {
		t.Fatal(err)
	}
	if n := len(methodsOf(log(), "thread/resume")); n != 1 {
		t.Fatalf("thread/resume per turn: %d", n)
	}
	// /compact reaches the live thread.
	r.Prompt = "/compact"
	if _, err := x.Start(ctx, r, &obs{}); err != nil {
		t.Fatal(err)
	}
	if len(methodsOf(log(), "thread/compact/start")) != 1 {
		t.Fatal("compact not sent")
	}
}

func TestCodexPersistentReportsFailedTurn(t *testing.T) {
	dir := t.TempDir()
	script := `#!/usr/bin/env python3
import sys, json
def send(o): sys.stdout.write(json.dumps(o) + "\n"); sys.stdout.flush()
for line in sys.stdin:
    m = json.loads(line); i = m.get("id"); meth = m.get("method")
    if meth == "initialize": send({"id": i, "result": {}})
    elif meth == "thread/start": send({"id": i, "result": {"thread": {"id": "T1"}}})
    elif meth == "turn/start":
        send({"id": i, "result": {"turn": {"id": "U1"}}})
        send({"method": "error", "params": {"error": {"message": "The 'x' model is not supported"}, "willRetry": False}})
        send({"method": "turn/completed", "params": {"turn": {"id": "U1", "error": {"message": "The 'x' model is not supported"}}}})
`
	if err := os.WriteFile(filepath.Join(dir, "codex"), []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	mgr := NewCodexSessionManager(nil)
	defer func() { _ = mgr.CloseAll(context.Background()) }()
	r := richReq(t)
	r.SessionMode, r.SessionKey = "persistent", "rs-fail"
	_, err := NewCodexExecutorWithManager(nil, mgr).Start(context.Background(), r, &obs{})
	ee, ok := err.(*ExecutionError)
	if !ok || !strings.Contains(ee.Reason, "not supported") {
		t.Fatalf("a failed turn must be an error with the provider's reason, got %v", err)
	}
}
