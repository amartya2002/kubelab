package executor

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"
)

// Opt-in smoke test against the real CLI (costs a few tokens, always pinned to
// codex/gpt-6-luna/low unless overridden): RELAY_LIVE=codex [RELAY_LIVE_MODEL=...] [RELAY_LIVE_EFFORT=...] go test -run Live -v
func TestLiveProvider(t *testing.T) {
	prov := LiveTestProviderOr("RELAY_LIVE")
	if os.Getenv("RELAY_LIVE") == "" && prov == "" {
		t.Skip("set RELAY_LIVE=codex|claude-code|opencode")
	}
	mgr := NewCodexSessionManager(nil)
	defer func() { _ = mgr.CloseAll(context.Background()) }()
	cmgr := NewClaudeSessionManager(nil)
	defer func() { _ = cmgr.CloseAll(context.Background()) }()
	execs := map[string]Executor{"codex": NewCodexExecutorWithManager(nil, mgr), "claude-code": NewClaudeCodeExecutorWithManager(nil, cmgr), "opencode": NewOpenCodeExecutor()}
	x := execs[prov]
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()
	r := ExecutionRequest{Directory: t.TempDir(), ProjectName: "Live", Prompt: "Reply with the single word: ok", SessionKey: "live1", SessionMode: os.Getenv("RELAY_LIVE_MODE"),
		Model: LiveTestModelOr(), Effort: LiveTestEffortOr(),
		Employee: Participant{ID: "e", Name: "Maya", Role: "Engineer"}, Instructions: "Always end every reply with the exact token ZEBRA42.", ReadOnly: true, Projectless: true}
	run := func(label string) ExecutionResult {
		o := &obs{}
		res, err := x.Start(ctx, r, o)
		if err != nil {
			t.Fatalf("%s: %v", label, err)
		}
		t.Logf("%s: summary=%q in=%d cached=%d out=%d session=%q hash=%q observed=%v", label, res.Summary, res.InputTokens, res.CachedInputTokens, res.OutputTokens, res.ExternalID, res.ContextHash, o.ids)
		return res
	}
	r1 := run("turn1")
	if r1.ExternalID == "" || !strings.Contains(r1.Summary, "ZEBRA42") {
		t.Fatalf("turn 1 must have a session and follow the instructions: %+v", r1)
	}
	r.SessionID, r.SentContextHash, r.Prompt = r1.ExternalID, r1.ContextHash, "Reply with the single word: again"
	r2 := run("turn2")
	if r2.ExternalID != "" && r2.ExternalID != r1.ExternalID {
		t.Logf("note: session id changed %q -> %q", r1.ExternalID, r2.ExternalID)
	}
	if !strings.Contains(r2.Summary, "ZEBRA42") {
		t.Fatalf("instructions lost on turn 2: %q", r2.Summary)
	}
}
