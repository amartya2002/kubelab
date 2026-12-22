package api_test

import (
	"strings"
	"testing"
)

// slash posts slash input and returns the turn body.
func slash(e *env, w, conv, content string) map[string]any {
	return e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/messages", map[string]any{"content": content}), 201).Body
}

func metaOf(t *testing.T, body map[string]any) map[string]any {
	t.Helper()
	m, _ := body["message"].(map[string]any)
	md, _ := m["metadata"].(map[string]any)
	if md == nil {
		t.Fatalf("message has no metadata: %v", body)
	}
	return md
}

func TestSlashUnknownRejected(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	_, conv, _ := e.world(w)
	r := e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/messages", map[string]any{"content": "/nope"})
	if r.Status != 422 && r.Status != 400 {
		t.Fatalf("status %d, want 4xx: %s", r.Status, r.Raw)
	}
}

func TestSlashLocalCommands(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	_, conv, emps := e.world(w)
	base := "/api/w/" + w + "/conversations/"

	// /rename
	body := slash(e, w, conv, "/rename Launch chat")
	if got := str(body["message"].(map[string]any), "content"); !strings.Contains(got, "Launch chat") {
		t.Fatalf("rename reply: %v", got)
	}
	if ex := body["executions"].([]any); len(ex) != 0 {
		t.Fatalf("/rename burned %d executions", len(ex))
	}

	// /tasks with no tasks yet: no executions, answered from the DB
	body = slash(e, w, conv, "/tasks")
	if ex := body["executions"].([]any); len(ex) != 0 {
		t.Fatalf("/tasks burned %d executions", len(ex))
	}
	if got := str(body["message"].(map[string]any), "content"); !strings.Contains(got, "Tasks") {
		t.Fatalf("tasks reply: %v", got)
	}

	// /add a new employee, then /remove them
	sam := str(e.create("/api/w/"+w+"/employees", map[string]any{"name": "Sam", "role": "QA lead"}), "id")
	body = slash(e, w, conv, "/add @Sam")
	if got := str(body["message"].(map[string]any), "content"); !strings.Contains(got, "Sam") {
		t.Fatalf("add reply: %v", got)
	}
	body = slash(e, w, conv, "/remove @Sam")
	if got := str(body["message"].(map[string]any), "content"); !strings.Contains(got, "Sam") {
		t.Fatalf("remove reply: %v", got)
	}
	_ = emps
	_ = sam

	// /export returns the transcript for download, no executions
	body = slash(e, w, conv, "/export")
	md := metaOf(t, body)
	if md["command"] != "export" || md["download"] == nil {
		t.Fatalf("export metadata: %v", md)
	}

	// /new creates a conversation and tells the client to navigate there
	body = slash(e, w, conv, "/new Fresh start")
	md = metaOf(t, body)
	target, _ := md["navigateTo"].(string)
	if target == "" || target == conv {
		t.Fatalf("new navigateTo: %v", md)
	}
	got := e.ok(e.do("GET", base+target, nil), 200).Body["conversation"].(map[string]any)
	if str(got, "title") != "Fresh start" {
		t.Fatalf("new title: %v", got)
	}

	// /fork copies the transcript into a new conversation
	body = slash(e, w, conv, "/fork Forked")
	md = metaOf(t, body)
	forked, _ := md["navigateTo"].(string)
	if forked == "" || forked == conv {
		t.Fatalf("fork navigateTo: %v", md)
	}
	msgs := e.ok(e.do("GET", base+forked+"/messages", nil), 200).Body["items"].([]any)
	if len(msgs) == 0 {
		t.Fatal("forked conversation has no copied messages")
	}

	// /find searches without an LLM call
	body = slash(e, w, conv, "/find Renamed")
	if ex := body["executions"].([]any); len(ex) != 0 {
		t.Fatalf("/find burned %d executions", len(ex))
	}
}

func TestSlashDraftCommand(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	_, conv, _ := e.world(w)
	body := slash(e, w, conv, "/summary")
	md := metaOf(t, body)
	if md["command"] != "artifact" || md["template"] != "summary" {
		t.Fatalf("draft metadata: %v", md)
	}
	if ex := body["executions"].([]any); len(ex) != 1 {
		t.Fatalf("want 1 draft execution, got %d", len(ex))
	}
}
