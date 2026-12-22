package executor

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type rec struct{ evs []Event }

func (r *rec) Emit(_ context.Context, ev Event) error { r.evs = append(r.evs, ev); return nil }
func (r *rec) RequestInput(context.Context, InputRequest) (string, error) {
	return "", nil
}
func (r *rec) Handoff(context.Context, HandoffRequest) (HandoffResult, error) {
	return HandoffResult{}, nil
}
func (r *rec) RecordFindings(context.Context, []Finding) error { return nil }
func (r *rec) PublishDecision(context.Context, Decision) error { return nil }

// fakeBin writes a shell script named bin that prints out and exits with code.
func fakeBin(t *testing.T, bin, out string, code int) {
	t.Helper()
	dir := t.TempDir()
	script := "#!/bin/sh\ncat >/dev/null\ncat <<'EOF'\n" + out + "\nEOF\nexit " + string(rune('0'+code)) + "\n"
	if err := os.WriteFile(filepath.Join(dir, bin), []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
}

func req(t *testing.T) ExecutionRequest {
	return ExecutionRequest{Directory: t.TempDir(), ProjectName: "P", Prompt: "do it", Employee: Participant{ID: "e1", Name: "Maya", Role: "Engineer"}}
}

func TestClaudeStream(t *testing.T) {
	fakeBin(t, "claude", `{"type":"stream_event","event":{"type":"content_block_start","index":0,"content_block":{"type":"text"}}}
{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"hello"}}}
{"type":"stream_event","event":{"type":"content_block_stop","index":0}}
{"type":"stream_event","event":{"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"t1","name":"Bash"}}}
{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"ls"}}]}}
{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"t1","content":"a.txt","is_error":false}]}}
{"type":"result","is_error":false,"usage":{"input_tokens":5,"output_tokens":7}}`, 0)
	r := &rec{}
	res, err := NewClaudeCodeExecutor().Start(context.Background(), req(t), r)
	if err != nil {
		t.Fatal(err)
	}
	if res.Summary != "hello" || res.InputTokens != 5 || res.OutputTokens != 7 {
		t.Fatalf("result %+v", res)
	}
	var sawDone bool
	for _, e := range r.evs {
		if a, ok := e.(Activity); ok && a.Key == "t1" && a.Status == ActivityDone && a.Detail == "a.txt" {
			sawDone = true
		}
	}
	if !sawDone {
		t.Fatalf("no completed activity: %+v", r.evs)
	}
}

func TestCodexMessageAndFailure(t *testing.T) {
	fakeBin(t, "codex", `{"type":"item.completed","item":{"id":"i0","type":"agent_message","text":"done"}}
{"type":"turn.completed","usage":{"input_tokens":3,"output_tokens":2}}`, 0)
	res, err := NewCodexExecutor().Start(context.Background(), req(t), &rec{})
	if err != nil || res.Summary != "done" || res.InputTokens != 3 {
		t.Fatalf("%+v %v", res, err)
	}
	fakeBin(t, "codex", `{"type":"turn.failed","error":{"message":"quota exceeded"}}`, 1)
	_, err = NewCodexExecutor().Start(context.Background(), req(t), &rec{})
	if err == nil || !strings.Contains(err.Error(), "quota exceeded") {
		t.Fatalf("want quota error, got %v", err)
	}
}

func TestOpenCodeText(t *testing.T) {
	fakeBin(t, "opencode", `{"type":"text","part":{"text":"hi"}}
{"type":"step_finish","part":{"tokens":{"input":4,"output":6,"reasoning":0,"cache":{"read":0,"write":0}}}}`, 0)
	res, err := NewOpenCodeExecutor().Start(context.Background(), req(t), &rec{})
	if err != nil || res.Summary != "hi" || res.OutputTokens != 6 {
		t.Fatalf("%+v %v", res, err)
	}
}

func TestMissingDirectoryAndBinary(t *testing.T) {
	r := req(t)
	r.Directory = ""
	if _, err := NewCodexExecutor().Start(context.Background(), r, &rec{}); err == nil || !strings.Contains(err.Error(), "No working folder") {
		t.Fatalf("got %v", err)
	}
	t.Setenv("PATH", t.TempDir())
	if _, err := NewOpenCodeExecutor().Start(context.Background(), req(t), &rec{}); err == nil || !strings.Contains(err.Error(), "not found on PATH") {
		t.Fatalf("got %v", err)
	}
}

func TestBuildPromptReadOnlyCodeReviewInstructions(t *testing.T) {
	r := req(t)
	r.ReadOnly = true
	r.Projectless = false
	r.Purpose = "turn"

	prompt := buildPrompt(r)
	for _, want := range []string{
		"Inspect the relevant source, configuration, and tests using read-only commands when needed.",
		"Diagnose the root cause",
		"give a concrete solution with exact file changes or a unified diff",
		"Do not claim a fix was applied.",
	} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("read-only prompt missing %q: %s", want, prompt)
		}
	}
}
