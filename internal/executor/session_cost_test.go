package executor

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// recordingBin installs a fake CLI that logs its args and stdin (one file per call) and prints out.
func recordingBin(t *testing.T, bin, out string) (calls func() []string) {
	t.Helper()
	dir, logDir := t.TempDir(), t.TempDir()
	script := "#!/bin/sh\nn=$(ls \"" + logDir + "\" | wc -l | tr -d ' ')\n" +
		"{ echo \"ARGS: $*\"; echo \"STDIN:\"; cat; } > \"" + logDir + "/call$n\"\ncat <<'EOF'\n" + out + "\nEOF\n"
	if err := os.WriteFile(filepath.Join(dir, bin), []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	return func() []string {
		ents, _ := os.ReadDir(logDir)
		var res []string
		for i := range ents {
			b, _ := os.ReadFile(filepath.Join(logDir, "call"+string(rune('0'+i))))
			res = append(res, string(b))
		}
		return res
	}
}

type obs struct {
	rec
	ids []string
}

func (o *obs) SessionStarted(_ context.Context, id string) { o.ids = append(o.ids, id) }

func richReq(t *testing.T) ExecutionRequest {
	r := req(t)
	r.ContextText = "[decision] Use Postgres: because"
	r.Instructions = "Be terse."
	r.Attachments = []Attachment{{Name: "Spec", Type: "notes", Content: "BIG-ATTACHMENT-BODY"}}
	return r
}

func TestCodexExecSendsContextOncePerSession(t *testing.T) {
	calls := recordingBin(t, "codex", `{"type":"thread.started","thread_id":"th1"}
{"type":"item.completed","item":{"id":"i","type":"agent_message","text":"ok"}}
{"type":"turn.completed","usage":{"input_tokens":100,"cached_input_tokens":80,"output_tokens":5}}`)
	x := NewCodexExecutor()
	r := richReq(t)
	o := &obs{}
	res, err := x.Start(context.Background(), r, o)
	if err != nil {
		t.Fatal(err)
	}
	if res.ContextHash == "" || res.ExternalID != "th1" || res.CachedInputTokens != 80 || res.InputTokens != 100 {
		t.Fatalf("first turn result %+v", res)
	}
	if len(o.ids) != 1 || o.ids[0] != "th1" {
		t.Fatalf("session observer not told: %v", o.ids)
	}
	// Second turn: same context, session known -> task only.
	r.SessionID, r.SentContextHash, r.Prompt = "th1", res.ContextHash, "next task"
	res2, err := x.Start(context.Background(), r, &obs{})
	if err != nil {
		t.Fatal(err)
	}
	if res2.ContextHash != "" {
		t.Fatalf("context must not be re-sent: %+v", res2)
	}
	// Third turn: attachment changed -> sent again, marked as an update.
	r.Attachments[0].Content = "CHANGED-BODY"
	r.Prompt = "third"
	res3, _ := x.Start(context.Background(), r, &obs{})
	if res3.ContextHash == "" || res3.ContextHash == res.ContextHash {
		t.Fatalf("changed context must be re-sent: %+v", res3)
	}
	c := calls()
	if len(c) != 3 {
		t.Fatalf("calls: %d", len(c))
	}
	if !strings.Contains(c[0], "BIG-ATTACHMENT-BODY") || !strings.Contains(c[0], "Task:\ndo it") {
		t.Fatalf("first call must carry context:\n%s", c[0])
	}
	if strings.Contains(c[1], "BIG-ATTACHMENT-BODY") || strings.Contains(c[1], "Use Postgres") || !strings.HasSuffix(strings.TrimSpace(c[1]), "next task") {
		t.Fatalf("second call must be the task only:\n%s", c[1])
	}
	if !strings.Contains(c[1], "resume th1") {
		t.Fatalf("second call must resume the session: %s", c[1])
	}
	if !strings.Contains(c[2], "CHANGED-BODY") || !strings.Contains(c[2], "Updated instructions") {
		t.Fatalf("third call must carry the update:\n%s", c[2])
	}
}

func TestOpenCodeResumesAndSendsContextOnce(t *testing.T) {
	calls := recordingBin(t, "opencode", `{"type":"text","sessionID":"ses_1","part":{"type":"text","text":"hi"}}
{"type":"step_finish","sessionID":"ses_1","part":{"tokens":{"input":10,"output":2,"reasoning":0,"cache":{"read":6,"write":1}}}}`)
	x := NewOpenCodeExecutor()
	r := richReq(t)
	o := &obs{}
	res, err := x.Start(context.Background(), r, o)
	if err != nil {
		t.Fatal(err)
	}
	if res.ExternalID != "ses_1" || len(o.ids) != 1 || res.CachedInputTokens != 6 || res.ContextHash == "" {
		t.Fatalf("result %+v ids %v", res, o.ids)
	}
	r.SessionID, r.SentContextHash, r.Prompt = "ses_1", res.ContextHash, "follow up"
	if _, err := x.Start(context.Background(), r, &obs{}); err != nil {
		t.Fatal(err)
	}
	c := calls()
	if !strings.Contains(c[0], "BIG-ATTACHMENT-BODY") || strings.Contains(c[0], "--session") {
		t.Fatalf("first call:\n%s", c[0])
	}
	if !strings.Contains(c[1], "--session ses_1") || strings.Contains(c[1], "BIG-ATTACHMENT-BODY") || !strings.Contains(c[1], "--session ses_1 follow up\n") {
		t.Fatalf("second call must resume with task only:\n%s", c[1])
	}
}

func TestClaudeResumesAndReportsCache(t *testing.T) {
	calls := recordingBin(t, "claude", `{"type":"system","session_id":"cs1"}
{"type":"result","is_error":false,"usage":{"input_tokens":3,"cache_creation_input_tokens":10,"cache_read_input_tokens":90,"output_tokens":4}}`)
	x := NewClaudeCodeExecutor()
	r := richReq(t)
	o := &obs{}
	res, err := x.Start(context.Background(), r, o)
	if err != nil || res.ExternalID != "cs1" || res.CachedInputTokens != 90 || res.InputTokens != 103 || len(o.ids) != 1 {
		t.Fatalf("res %+v err %v ids %v", res, err, o.ids)
	}
	r.SessionID, r.Prompt = "cs1", "more"
	if _, err := x.Start(context.Background(), r, &obs{}); err != nil {
		t.Fatal(err)
	}
	c := calls()
	if !strings.Contains(c[1], "--resume cs1") || !strings.HasSuffix(strings.TrimSpace(c[1]), "more") {
		t.Fatalf("resume call:\n%s", c[1])
	}
	// The appended system prompt must be byte-identical across turns so the provider prompt cache hits.
	sys := func(s string) string {
		i := strings.Index(s, "--append-system-prompt ")
		return s[i : i+strings.Index(s[i:], "\nSTDIN:")]
	}
	if !strings.Contains(c[0], "BIG-ATTACHMENT-BODY") {
		t.Fatalf("system prompt lost context")
	}
	if a, b := sys(c[0]), sys(c[1]); !strings.Contains(b, "BIG-ATTACHMENT-BODY") || strings.Count(a, "\n") != strings.Count(b, "\n") {
		t.Fatalf("system prompt differs between turns:\n%s\n---\n%s", a, b)
	}
}

func TestSessionKeptWhenRunFails(t *testing.T) {
	fakeBin(t, "claude", `{"type":"system","session_id":"keep-me"}
{"type":"result","is_error":true,"result":"boom","usage":{}}`, 0)
	o := &obs{}
	_, err := NewClaudeCodeExecutor().Start(context.Background(), req(t), o)
	if err == nil || len(o.ids) != 1 || o.ids[0] != "keep-me" {
		t.Fatalf("failed run must still report its session: err=%v ids=%v", err, o.ids)
	}
}

func TestCompactNeedsOwnSession(t *testing.T) {
	for _, x := range []Executor{NewClaudeCodeExecutor(), NewCodexExecutor()} {
		r := req(t)
		r.Prompt = "/compact"
		if _, err := x.Start(context.Background(), r, &rec{}); err == nil || !strings.Contains(err.Error(), "no ") {
			t.Fatalf("%s: compact without a session must fail clearly, got %v", x.Provider(), err)
		}
	}
}

func TestCostMicrosCacheDiscount(t *testing.T) {
	full := CostMicros("claude-code", "sonnet", 1_000_000, 0, 0)
	cached := CostMicros("claude-code", "sonnet", 1_000_000, 1_000_000, 0)
	if full != 3_000_000 || cached != 300_000 {
		t.Fatalf("full %d cached %d", full, cached)
	}
	if CostMicros("claude-code", "sonnet", 100, 500, 0) != CostMicros("claude-code", "sonnet", 100, 100, 0) {
		t.Fatal("cached must be clamped to input")
	}
}

func TestOpenCodePersistentEnsuresService(t *testing.T) {
	openCodeService.Lock()
	openCodeService.checked = time.Time{}
	openCodeService.Unlock()
	calls := recordingBin(t, "opencode", `{"type":"text","sessionID":"ses_1","part":{"type":"text","text":"hi"}}`)
	r := richReq(t)
	r.SessionMode = "persistent"
	if _, err := NewOpenCodeExecutor().Start(context.Background(), r, &obs{}); err != nil {
		t.Fatal(err)
	}
	r.SessionID, r.Prompt = "ses_1", "again"
	if _, err := NewOpenCodeExecutor().Start(context.Background(), r, &obs{}); err != nil {
		t.Fatal(err)
	}
	var runs, svc int
	for _, c := range calls() {
		switch {
		case strings.Contains(c, "ARGS: service"):
			svc++
		case strings.Contains(c, "ARGS: run"):
			runs++
		}
	}
	// status prints nothing, so the service is started once; the second turn is inside the check window.
	if runs != 2 || svc != 2 {
		t.Fatalf("runs %d, service calls %d (want status+start once, then none): %v", runs, svc, calls())
	}
}
