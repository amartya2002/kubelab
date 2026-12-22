package executor

import (
	"context"
	"strings"
	"testing"
)

func TestRosterQuestion(t *testing.T) {
	yes := []string{
		"how many teams do I have right now",
		"how many employees do I have",
		"what projects and teams do we have right now?",
		"list all employees",
		"who is on the Design team?",
		"show me my subteams",
		"tell me about the Engineering team",
	}
	for _, p := range yes {
		if !rosterQuestion(p) {
			t.Errorf("want roster question, got false: %q", p)
		}
	}
	no := []string{
		"Create two teams, Design and Engineering, with two employees each.",
		"Create an employee called Sam, a QA lead, and add them to a new QA team.",
		"Build the teams page",
		"Fix the login bug",
		"List all tasks",
		"Review my change",
	}
	for _, p := range no {
		if rosterQuestion(p) {
			t.Errorf("want work prompt, got true: %q", p)
		}
	}
}

func TestBuildPromptIncludesRoster(t *testing.T) {
	r := req(t)
	r.WorkspaceSnapshot = "Employees (2): Ana — Engineer; Sam — QA lead\nTeams (1): Design (members: Ana)"
	prompt := buildPrompt(r)
	for _, want := range []string{"Workspace roster", "Employees (2)", "Teams (1)", "never say you cannot see them"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("prompt missing %q:\n%s", want, prompt)
		}
	}
	if strings.Contains(buildPrompt(req(t)), "Workspace roster") {
		t.Fatal("prompt without a snapshot must not mention the roster")
	}
}

func TestMockAnswersRosterQuestion(t *testing.T) {
	m := &MockExecutor{Pace: 0.01}
	r := req(t)
	r.Prompt = "how many teams and employees do I have"
	r.Employee = Participant{ID: "e1", Name: "Maya", Role: "Engineer"}
	r.WorkspaceSnapshot = "Employees (2): Ana — Engineer; Sam — QA lead\nTeams (1): Design (members: Ana)"
	rec := &rec{}
	res, err := m.Start(context.Background(), r, rec)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(res.Summary, "workspace question") {
		t.Fatalf("want roster summary, got %q", res.Summary)
	}
	var text strings.Builder
	for _, e := range rec.evs {
		if d, ok := e.(MessageDelta); ok {
			text.WriteString(d.Text)
		}
	}
	for _, want := range []string{"Ana", "Sam", "Design"} {
		if !strings.Contains(text.String(), want) {
			t.Fatalf("roster answer missing %q: %q", want, text.String())
		}
	}
}

func TestMockIgnoresWorkPromptForRoster(t *testing.T) {
	if _, ok := rosterAnswer(ExecutionRequest{Prompt: "Create two teams, Design and Engineering", WorkspaceSnapshot: "Teams (0): none yet"}); ok {
		t.Fatal("creation prompts must take the work path, not the roster path")
	}
	if _, ok := rosterAnswer(ExecutionRequest{Prompt: "how many teams do I have"}); ok {
		t.Fatal("roster questions without a snapshot must not take the roster path")
	}
}
