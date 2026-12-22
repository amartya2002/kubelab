package agent

import (
	"strings"
	"testing"
)

func TestExtract(t *testing.T) {
	text := "Sure, I will do that.\n\n```relay\n{\"action\":\"create_employee\",\"name\":\"Sam\",\"role\":\"QA\"}\n```\nDone.\n```relay\n[{\"action\":\"create_task\",\"title\":\"A\"},{\"action\":\"create_task\",\"title\":\"B\"}]\n```\n```relay\nnot json\n```\n```go\nfmt.Println()\n```"
	clean, calls := Extract(text)
	if strings.Contains(clean, "relay") || !strings.Contains(clean, "Sure, I will do that.") || !strings.Contains(clean, "Done.") || !strings.Contains(clean, "fmt.Println()") {
		t.Fatalf("clean text wrong: %q", clean)
	}
	if len(calls) != 4 {
		t.Fatalf("calls: %+v", calls)
	}
	if calls[0].Name != "create_employee" || calls[0].Args["name"] != "Sam" || calls[0].Args["action"] != nil {
		t.Fatalf("first: %+v", calls[0])
	}
	if calls[1].Name != "create_task" || calls[2].Args["title"] != "B" || calls[3].Err == "" {
		t.Fatalf("rest: %+v", calls)
	}
	if c, n := Extract("no actions here"); c != "no actions here" || n != nil {
		t.Fatal("plain text must pass through")
	}
}

func TestPolicyDeniesByDefault(t *testing.T) {
	p := Default()
	p.AssistantID = "emp_a"
	for _, id := range []string{"emp_a", "emp_b", ""} {
		if len(p.AllowedCapabilities(id)) != 0 || Instructions(p, id) != "" {
			t.Fatalf("%q must have nothing by default", id)
		}
	}
}

func TestAssistantGrantAndMasterSwitch(t *testing.T) {
	p := Policy{AssistantID: "emp_a", Assistant: Assistant{Capabilities: map[string]bool{"teams.manage": true, "bogus": true, "tasks.create": false}}}.Normalize()
	if p.Allowed("emp_a", "teams.manage") {
		t.Fatal("the master switch is off: the assistant may do nothing")
	}
	p.Assistant.Enabled = true
	if !p.Allowed("emp_a", "teams.manage") || p.Allowed("emp_a", "tasks.create") || p.Allowed("emp_a", "bogus") {
		t.Fatalf("assistant grant wrong: %v", p.AllowedCapabilities("emp_a"))
	}
	if _, ok := p.Assistant.Capabilities["bogus"]; ok {
		t.Fatal("unknown capability kept")
	}
	if p.Allowed("emp_b", "teams.manage") {
		t.Fatal("the assistant's grant must not reach other employees")
	}
}

func TestEmployeeGrantsAreIndependent(t *testing.T) {
	p := Policy{AssistantID: "emp_a", Assistant: Assistant{Enabled: true, Capabilities: map[string]bool{"employees.delete": true}},
		Employees: map[string]Grant{
			"emp_m": {Capabilities: map[string]bool{"conversations.create": true, "conversations.update": true, "conversations.delete": true}},
			"emp_s": {Capabilities: map[string]bool{"tasks.create": true}},
			"emp_e": {Capabilities: map[string]bool{"tasks.create": false}},
			"emp_a": {Capabilities: map[string]bool{"teams.delete": true}}, // the assistant has no per-employee grant
		}}.Normalize()
	cases := []struct {
		emp, cap string
		want     bool
	}{
		{"emp_m", "conversations.create", true}, {"emp_m", "conversations.delete", true}, {"emp_m", "tasks.create", false},
		{"emp_s", "tasks.create", true}, {"emp_s", "conversations.create", false},
		{"emp_e", "tasks.create", false}, {"emp_x", "tasks.create", false},
		{"emp_a", "teams.delete", false}, {"emp_a", "employees.delete", true},
		{"emp_m", "employees.delete", false}, // the assistant's grant never leaks
	}
	for _, c := range cases {
		if got := p.Allowed(c.emp, c.cap); got != c.want {
			t.Errorf("Allowed(%s,%s)=%v want %v", c.emp, c.cap, got, c.want)
		}
	}
	if _, ok := p.Employees["emp_e"]; ok {
		t.Fatal("an employee with nothing granted must not be stored")
	}
	in := Instructions(p, "emp_m")
	if !strings.Contains(in, "create_conversation") || !strings.Contains(in, "update_conversation") || !strings.Contains(in, "delete_conversation") || strings.Contains(in, "- create_task:") {
		t.Fatalf("instructions must list only this employee's actions:\n%s", in)
	}
	n := Policy{MaxActionsPerRun: 999, MaxMessagesPerRun: -4, MaxDelegationDepth: 99}.Normalize()
	if n.MaxActionsPerRun != 200 || n.MaxMessagesPerRun != 0 || n.MaxDelegationDepth != 8 {
		t.Fatalf("limits not clamped: %+v", n)
	}
}

func TestResolve(t *testing.T) {
	items := []namedRef{{ID: "emp_1", Name: "Sam"}, {ID: "emp_2", Name: "Maya"}}
	if r, err := resolve("employee", "sam", items); err != nil || r.ID != "emp_1" {
		t.Fatalf("%v %v", r, err)
	}
	if r, err := resolve("employee", "emp_2", items); err != nil || r.Name != "Maya" {
		t.Fatalf("%v %v", r, err)
	}
	if _, err := resolve("employee", "Bob", items); err == nil || !strings.Contains(err.Error(), "Sam, Maya") {
		t.Fatalf("error must list who exists: %v", err)
	}
}

func TestTeamInstructionsDescribeSubteams(t *testing.T) {
	p := Policy{AssistantID: "emp_a", Assistant: Assistant{Enabled: true, Capabilities: map[string]bool{"teams.manage": true}}}.Normalize()
	in := Instructions(p, "emp_a")
	if !strings.Contains(in, "nested subteams") || !strings.Contains(in, "create_subteam") || !strings.Contains(in, "parentTeam") || !strings.Contains(in, "Members are optional") {
		t.Fatalf("team instructions omit hierarchy guidance: %s", in)
	}
}
