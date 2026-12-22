package api_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/psylog/relay/internal/executor"
)

// fakeAgentCodex is a `codex exec` stand-in. Call n answers with the text in <dir>/reply<n> (written by the test
// before it triggers the run), and logs its stdin to <dir>/call<n>.
func fakeAgentCodex(t *testing.T) (dir string, reply func(n int, text string)) {
	t.Helper()
	bin, dir := t.TempDir(), t.TempDir()
	script := `#!/bin/sh
if [ "$1" = debug ]; then echo '{"models":[]}'; exit 0; fi
[ "$1" = exec ] || exit 0
n=$(ls "` + dir + `" | grep -c '^call')
cat > "` + dir + `/call$n"
echo '{"type":"thread.started","thread_id":"thr-'$n'"}'
if [ -f "` + dir + `/reply$n" ]; then cat "` + dir + `/reply$n"; else echo '{"type":"item.completed","item":{"id":"a","type":"agent_message","text":"ok"}}'; fi
echo '{"type":"turn.completed","usage":{"input_tokens":10,"cached_input_tokens":0,"output_tokens":1}}'
`
	if err := os.WriteFile(filepath.Join(bin, "codex"), []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
	executor.ResetDiscovery()
	t.Cleanup(executor.ResetDiscovery)
	return dir, func(n int, text string) {
		line, _ := json.Marshal(map[string]any{"type": "item.completed", "item": map[string]any{"id": "a", "type": "agent_message", "text": text}})
		_ = os.WriteFile(filepath.Join(dir, "reply"+string(rune(48+n))), append(line, 10), 0o644)
	}
}

func block(actions ...map[string]any) string {
	b, _ := json.Marshal(actions)
	return "On it.\n\n```relay\n" + string(b) + "\n```"
}

type agentWorld struct {
	e             *env
	w, proj, conv string
	maya, sam     string
	base          string
}

func newAgentWorld(t *testing.T) *agentWorld {
	e := newEnv(t)
	w := e.bootstrap()
	e.ok(e.do("PUT", "/api/settings", map[string]any{"sessionMode": "resume"}), 200)
	proj := str(e.create("/api/w/"+w+"/projects", map[string]any{"name": "Portal", "directory": os.TempDir()}), "id")
	maya := str(e.create("/api/w/"+w+"/employees", map[string]any{"name": "Maya", "role": "Lead"}), "id")
	sam := str(e.create("/api/w/"+w+"/employees", map[string]any{"name": "Sam", "role": "QA"}), "id")
	conv := str(e.create("/api/w/"+w+"/conversations", map[string]any{"projectId": proj, "title": "Plan", "provider": "codex", "participantIds": []string{maya}}), "id")
	return &agentWorld{e: e, w: w, proj: proj, conv: conv, maya: maya, sam: sam, base: "/api/w/" + w}
}

func (a *agentWorld) policy(p map[string]any) {
	a.e.ok(a.e.do("PUT", a.base+"/agent-policy", p), 200)
}

// grant gives one employee exactly these capabilities (plus any limits in extra); nobody else gets anything.
func (a *agentWorld) grant(employeeID string, caps map[string]bool, extra map[string]any) {
	p := map[string]any{"employees": map[string]any{employeeID: map[string]any{"capabilities": caps}}}
	for k, v := range extra {
		p[k] = v
	}
	a.policy(p)
}

func (a *agentWorld) actions() []map[string]any {
	items := a.e.ok(a.e.do("GET", a.base+"/agent-actions", nil), 200).Body["items"].([]any)
	var out []map[string]any
	for i := len(items) - 1; i >= 0; i-- { // oldest first
		out = append(out, items[i].(map[string]any))
	}
	return out
}

// waitActions waits until n actions have been recorded: they run just after the reply is marked complete.
func (a *agentWorld) waitActions(n int) []map[string]any {
	a.e.t.Helper()
	eventually(a.e.t, "agent actions recorded", func() bool { return len(a.actions()) >= n })
	return a.actions()
}

func (a *agentWorld) systemMessages() string {
	items := a.e.ok(a.e.do("GET", a.base+"/conversations/"+a.conv+"/messages", nil), 200).Body["items"].([]any)
	var lines []string
	for _, it := range items {
		m := it.(map[string]any)
		if str(m, "kind") == "system" {
			lines = append(lines, str(m, "content"))
		}
	}
	return strings.Join(lines, "\n")
}

func (a *agentWorld) employees() map[string]map[string]any {
	out := map[string]map[string]any{}
	for _, it := range a.e.ok(a.e.do("GET", a.base+"/employees", nil), 200).Body["items"].([]any) {
		m := it.(map[string]any)
		out[str(m, "name")] = m
	}
	return out
}

func TestAgentActionsOffByDefaultAndBlocked(t *testing.T) {
	dir, reply := fakeAgentCodex(t)
	a := newAgentWorld(t)
	reply(0, block(map[string]any{"action": "create_employee", "name": "Rex", "role": "Dev"}))
	a.e.sendAndWait(a.w, a.conv, "hire Rex", 1)
	in, _ := os.ReadFile(filepath.Join(dir, "call0"))
	if strings.Contains(string(in), "relay") && strings.Contains(string(in), "act inside Relay") {
		t.Fatalf("with the feature off the model must not be told about actions:\n%s", in)
	}
	acts := a.waitActions(1)
	if _, ok := a.employees()["Rex"]; ok {
		t.Fatal("an employee was created while employee actions were off")
	}
	if len(acts) != 1 || acts[0]["status"] != "blocked" || !strings.Contains(str(acts[0], "message"), "off for them") {
		t.Fatalf("audit: %v", acts)
	}
	if !strings.Contains(a.systemMessages(), "Not allowed") {
		t.Fatalf("the conversation must say what was refused: %q", a.systemMessages())
	}
}

func TestAgentActionsAllowedAndLimited(t *testing.T) {
	dir, reply := fakeAgentCodex(t)
	a := newAgentWorld(t)
	a.grant(a.maya, map[string]bool{"employees.create": true, "tasks.create": true}, map[string]any{"maxActionsPerRun": 3, "maxMessagesPerRun": 3, "maxDelegationDepth": 2, "maxEmployeesPerRun": 1})
	reply(0, block(
		map[string]any{"action": "create_employee", "name": "Rex", "role": "Developer", "instructions": "Be careful.", "canEditFiles": true},
		map[string]any{"action": "create_employee", "name": "Tia", "role": "Tester"},
		map[string]any{"action": "create_task", "title": "Write tests", "assignee": "Rex"},
		map[string]any{"action": "create_task", "title": "One too many"},
	))
	a.e.sendAndWait(a.w, a.conv, "build the team", 1)
	in, _ := os.ReadFile(filepath.Join(dir, "call0"))
	for _, want := range []string{"act inside Relay", "create_employee", "create_task"} {
		if !strings.Contains(string(in), want) {
			t.Fatalf("model not told about %q:\n%s", want, in)
		}
	}
	if strings.Contains(string(in), "send_message") || strings.Contains(string(in), "create_project") || strings.Contains(string(in), "archive_employee") {
		t.Fatalf("model told about actions it may not use:\n%s", in)
	}
	acts := a.waitActions(4)
	emps := a.employees()
	rex, ok := emps["Rex"]
	if !ok || emps["Tia"] != nil {
		t.Fatalf("only one employee may be created per reply: %v", emps)
	}
	if rex["canEditFiles"] != false {
		t.Fatalf("an employee must not grant file editing unless the owner allows it: %v", rex["canEditFiles"])
	}
	tasks := a.e.ok(a.e.do("GET", a.base+"/tasks?projectId="+a.proj, nil), 200).Body["items"].([]any)
	var found bool
	for _, it := range tasks {
		m := it.(map[string]any)
		if str(m, "title") == "Write tests" && str(m, "assigneeId") == str(rex, "id") {
			found = true
		}
	}
	if !found {
		t.Fatalf("task not created and assigned: %v", tasks)
	}
	var statuses []string
	for _, x := range acts {
		statuses = append(statuses, str(x, "action")+":"+str(x, "status"))
	}
	want := "create_employee:done,create_employee:blocked,create_task:done,create_task:blocked"
	if strings.Join(statuses, ",") != want {
		t.Fatalf("audit %v want %s", statuses, want)
	}
	if str(acts[3], "message") == "" || !strings.Contains(str(acts[3], "message"), "limit") {
		t.Fatalf("over the action limit must say so: %v", acts[3])
	}
	sys := a.systemMessages()
	if !strings.Contains(sys, "created the employee “Rex”") || !strings.Contains(sys, "Not allowed") {
		t.Fatalf("system message: %q", sys)
	}
}

func TestAgentMessagingChainAndDepth(t *testing.T) {
	_, reply := fakeAgentCodex(t)
	a := newAgentWorld(t)
	lee := str(a.e.create(a.base+"/employees", map[string]any{"name": "Lee", "role": "Reviewer"}), "id")
	send := map[string]any{"capabilities": map[string]bool{"messages.send": true}}
	a.policy(map[string]any{"employees": map[string]any{a.maya: send, a.sam: send}, "maxActionsPerRun": 5, "maxMessagesPerRun": 3, "maxDelegationDepth": 1, "maxEmployeesPerRun": 0})
	// Maya (user-started, depth 0) asks Sam; Sam (depth 1) tries to ask Lee, which depth limit 1 refuses.
	reply(0, block(map[string]any{"action": "send_message", "to": "Sam", "message": "Please test the login page."}))
	reply(1, block(map[string]any{"action": "send_message", "to": "Lee", "message": "Please review."}))
	a.e.sendAndWait(a.w, a.conv, "get Sam to test login", 1)
	// Sam's run was started by Maya's message.
	t.Cleanup(func() {
		if t.Failed() {
			t.Logf("actions: %v\nsystem: %s", a.actions(), a.systemMessages())
		}
	})
	eventually(t, "Sam replies", func() bool {
		items := a.e.do("GET", a.base+"/executions?conversationId="+a.conv, nil).Body["items"].([]any)
		done := 0
		for _, it := range items {
			if str(it.(map[string]any), "status") == "completed" {
				done++
			}
		}
		return done == 2 && len(a.actions()) == 2
	})
	items := a.e.do("GET", a.base+"/executions?conversationId="+a.conv, nil).Body["items"].([]any)
	var samExec map[string]any
	for _, it := range items {
		if m := it.(map[string]any); str(m, "employeeId") == a.sam {
			samExec = m
		}
	}
	if samExec == nil || samExec["parentExecutionId"] == nil {
		t.Fatalf("Sam's run must be linked to Maya's: %v", samExec)
	}
	msgs := a.e.ok(a.e.do("GET", a.base+"/conversations/"+a.conv+"/messages", nil), 200).Body["items"].([]any)
	var fromMaya bool
	for _, it := range msgs {
		m := it.(map[string]any)
		if str(m, "authorType") == "employee" && str(m, "authorId") == a.maya && strings.Contains(str(m, "content"), "test the login") {
			fromMaya = true
		}
	}
	if !fromMaya {
		t.Fatal("the message to Sam must be authored by Maya")
	}
	acts := a.actions()
	if acts[0]["status"] != "done" || acts[1]["status"] != "blocked" || !strings.Contains(str(acts[1], "message"), "level") {
		t.Fatalf("depth limit not enforced: %v", acts)
	}
	_ = lee
}

func TestAgentCannotChangeOwnPermissions(t *testing.T) {
	a := newAgentWorld(t)
	// Only the owner may change the policy, and it validates.
	a.e.ok(a.e.do("PUT", a.base+"/agent-policy", map[string]any{"maxActionsPerRun": 0}), 200) // clamped, not rejected
	p := a.e.ok(a.e.do("GET", a.base+"/agent-policy", nil), 200).Body
	if pol := p["policy"].(map[string]any); pol["maxActionsPerRun"].(float64) != 1 {
		t.Fatalf("limits must be clamped: %v", pol)
	}
	if caps := p["capabilities"].([]any); len(caps) < 8 {
		t.Fatalf("capability catalog missing: %v", caps)
	}
	a.e.ok(a.e.do("PUT", a.base+"/agent-policy", map[string]any{"nonsense": 1}), 422)
}

// Opt-in: does a real CLI follow the action format? Always pinned to codex/gpt-6-luna/low unless overridden:
// RELAY_LIVE_AGENT=codex [RELAY_LIVE_MODEL=...] [RELAY_LIVE_EFFORT=...] go test ./internal/api -run LiveAgent -v
func TestLiveAgentFollowsActionFormat(t *testing.T) {
	prov := executor.LiveTestProviderOr("RELAY_LIVE_AGENT")
	if os.Getenv("RELAY_LIVE_AGENT") == "" && prov == "" {
		t.Skip("set RELAY_LIVE_AGENT=codex|claude-code|opencode")
	}
	executor.WarmCatalog() // model discovery runs in the background
	time.Sleep(5 * time.Second)
	e := newEnv(t)
	w := e.bootstrap()
	base := "/api/w/" + w
	proj := str(e.create(base+"/projects", map[string]any{"name": "Portal", "directory": t.TempDir()}), "id")
	maya := str(e.create(base+"/employees", map[string]any{"name": "Maya", "role": "Lead"}), "id")
	conv := str(e.create(base+"/conversations", map[string]any{"projectId": proj, "title": "Plan", "provider": prov, "model": executor.LiveTestModelOr(), "effort": executor.LiveTestEffortOr(), "participantIds": []string{maya}}), "id")
	e.ok(e.do("PUT", base+"/agent-policy", map[string]any{"employees": map[string]any{maya: map[string]any{"capabilities": map[string]bool{"employees.create": true, "tasks.create": true}}}}), 200)
	e.sendAndWait(w, conv, "Please hire a QA engineer named Sam, and add a task called \"Write smoke tests\" to this project assigned to Sam.", 1)
	a := &agentWorld{e: e, w: w, proj: proj, conv: conv, base: base}
	t.Cleanup(func() {
		if t.Failed() {
			for _, it := range e.do("GET", base+"/conversations/"+conv+"/messages", nil).Body["items"].([]any) {
				m := it.(map[string]any)
				t.Logf("[%s/%s] %v", str(m, "kind"), str(m, "status"), str(m, "content"))
			}
		}
	})
	acts := a.waitActions(2)
	t.Logf("actions: %v\nsystem: %s", acts, a.systemMessages())
	if _, ok := a.employees()["Sam"]; !ok {
		t.Fatal("Sam was not created")
	}
}

func TestAgentDeleteActionsNeedTheirOwnSwitch(t *testing.T) {
	_, reply := fakeAgentCodex(t)
	a := newAgentWorld(t)
	team := str(a.e.create(a.base+"/teams", map[string]any{"name": "Ops"}), "id")
	old := str(a.e.create(a.base+"/projects", map[string]any{"name": "Old"}), "id")
	a.grant(a.maya, map[string]bool{"projects.update": true, "teams.delete": true}, nil)
	reply(0, block(
		map[string]any{"action": "update_project", "project": "Old", "name": "Older"},
		map[string]any{"action": "delete_team", "team": "Ops"},
		map[string]any{"action": "delete_project", "project": "Older"}, // projects.delete is off
	))
	a.e.sendAndWait(a.w, a.conv, "tidy up", 1)
	acts := a.waitActions(3)
	got := []string{}
	for _, x := range acts {
		got = append(got, str(x, "action")+":"+str(x, "status"))
	}
	if strings.Join(got, ",") != "update_project:done,delete_team:done,delete_project:blocked" {
		t.Fatalf("audit: %v", got)
	}
	a.e.ok(a.e.do("GET", a.base+"/teams/"+team, nil), 404)
	p := a.e.ok(a.e.do("GET", a.base+"/projects/"+old, nil), 200).Body["project"].(map[string]any)
	if str(p, "name") != "Older" {
		t.Fatalf("project should be renamed, not deleted: %v", p)
	}
}

func TestAgentCanDeleteEmployeesButNotItself(t *testing.T) {
	_, reply := fakeAgentCodex(t)
	a := newAgentWorld(t)
	a.grant(a.maya, map[string]bool{"employees.delete": true}, nil)
	reply(0, block(
		map[string]any{"action": "delete_employee", "employee": "Sam"},
		map[string]any{"action": "delete_employee", "employee": "Maya"},
	))
	a.e.sendAndWait(a.w, a.conv, "remove Sam", 1)
	acts := a.waitActions(2)
	if str(acts[0], "status") != "done" || str(acts[1], "status") != "blocked" {
		t.Fatalf("audit: %v", acts)
	}
	if _, ok := a.employees()["Sam"]; ok {
		t.Fatal("Sam should be deleted")
	}
	if _, ok := a.employees()["Maya"]; !ok {
		t.Fatal("Maya must survive")
	}
}

func TestGrantsAreIndependentPerEmployee(t *testing.T) {
	dir, reply := fakeAgentCodex(t)
	a := newAgentWorld(t)
	a.grant(a.maya, map[string]bool{"conversations.create": true, "conversations.update": true, "conversations.delete": true}, nil)
	a.e.ok(a.e.do("PUT", a.base+"/conversations/"+a.conv+"/participants", map[string]any{"employeeIds": []string{a.maya, a.sam}}), 200)

	reply(0, block(map[string]any{"action": "create_conversation", "title": "Backend Discussions", "members": []string{"Sam"}}))
	a.e.sendAndWait(a.w, a.conv, "@Maya start a conversation", 1)
	reply(1, block(map[string]any{"action": "create_conversation", "title": "Sam Chat"}))
	a.e.sendAndWait(a.w, a.conv, "@Sam start a conversation", 2)

	acts := a.waitActions(2)
	if acts[0]["status"] != "done" || acts[1]["status"] != "blocked" {
		t.Fatalf("Maya must be allowed and Sam refused: %v", acts)
	}
	maya, _ := os.ReadFile(filepath.Join(dir, "call0"))
	sam, _ := os.ReadFile(filepath.Join(dir, "call1"))
	if !strings.Contains(string(maya), "create_conversation") || strings.Contains(string(sam), "create_conversation") {
		t.Fatalf("only the employee with access may be told about the action:\nMaya:\n%s\nSam:\n%s", maya, sam)
	}
	var created, refused bool
	for _, it := range a.e.ok(a.e.do("GET", a.base+"/conversations?limit=50", nil), 200).Body["items"].([]any) {
		switch str(it.(map[string]any), "title") {
		case "Backend Discussions":
			created = true
		case "Sam Chat":
			refused = true
		}
	}
	if !created || refused {
		t.Fatalf("created=%v refused=%v", created, refused)
	}
}

func TestAssistantHasItsOwnMasterSwitchAndGrant(t *testing.T) {
	_, reply := fakeAgentCodex(t)
	a := newAgentWorld(t)
	var assistant string
	for _, e := range a.employees() {
		if str(e, "name") == "Relay Assistant" {
			assistant = str(e, "id")
		}
	}
	if assistant == "" {
		t.Fatal("workspace has no Relay Assistant")
	}
	pol := a.e.ok(a.e.do("GET", a.base+"/agent-policy", nil), 200).Body["policy"].(map[string]any)
	if pol["assistantId"] != assistant || pol["assistant"].(map[string]any)["enabled"] != false {
		t.Fatalf("the assistant is resolved by the server and off by default: %v", pol)
	}
	a.e.ok(a.e.do("PUT", a.base+"/conversations/"+a.conv+"/participants", map[string]any{"employeeIds": []string{assistant}}), 200)
	reply(0, block(map[string]any{"action": "create_team", "name": "Ops"}))
	// Capabilities set, master switch off: refused.
	a.policy(map[string]any{"assistant": map[string]any{"enabled": false, "capabilities": map[string]bool{"teams.manage": true}}})
	a.e.sendAndWait(a.w, a.conv, "make a team", 1)
	if acts := a.waitActions(1); acts[0]["status"] != "blocked" {
		t.Fatalf("master switch off must refuse: %v", acts)
	}
	// Master switch on: allowed.
	reply(1, block(map[string]any{"action": "create_team", "name": "Ops"}))
	a.policy(map[string]any{"assistant": map[string]any{"enabled": true, "capabilities": map[string]bool{"teams.manage": true}}})
	a.e.sendAndWait(a.w, a.conv, "make a team again", 2)
	if acts := a.waitActions(2); acts[1]["status"] != "done" {
		t.Fatalf("master switch on must allow: %v", acts)
	}
}

func TestPolicyIgnoresForeignEmployeesAndAssistantOverride(t *testing.T) {
	a := newAgentWorld(t)
	a.policy(map[string]any{"assistantId": a.sam, "employees": map[string]any{"emp_not_here": map[string]any{"capabilities": map[string]bool{"tasks.create": true}}, a.sam: map[string]any{"capabilities": map[string]bool{"tasks.create": true}}}})
	pol := a.e.ok(a.e.do("GET", a.base+"/agent-policy", nil), 200).Body["policy"].(map[string]any)
	if pol["assistantId"] == a.sam {
		t.Fatal("a client must not choose the assistant")
	}
	emps := pol["employees"].(map[string]any)
	if _, ok := emps["emp_not_here"]; ok || len(emps) != 1 {
		t.Fatalf("grants for people outside the workspace must be dropped: %v", emps)
	}
}
