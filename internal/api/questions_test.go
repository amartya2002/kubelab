package api_test

import (
	"testing"

	questionpkg "github.com/psylog/relay/internal/questions"
)

func TestQuestionSchemaEndpointAndValidationDoNotPersist(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	schema := e.ok(e.do("GET", "/api/w/"+wid+"/questions/schema", nil), 200).Body
	if schema["$id"] != "https://kubelab.dev/schemas/question-1.0.0.json" {
		t.Fatalf("unexpected question schema: %#v", schema["$id"])
	}
	pkg := map[string]any{
		"schemaVersion": "1.0.0", "id": "networking-check", "version": "1.0.0",
		"title": "Service routes to no endpoints", "type": "troubleshooting", "difficulty": "medium",
		"description": "Find and correct the routing problem.",
	}
	result := e.ok(e.do("POST", "/api/w/"+wid+"/questions/validate", map[string]any{"package": pkg}), 200).Body
	if result["valid"] != true || result["id"] != "networking-check" {
		t.Fatalf("unexpected validation result: %#v", result)
	}
	e.ok(e.do("POST", "/api/w/"+wid+"/questions/validate", map[string]any{"package": map[string]any{"schemaVersion": "1.0.0"}}), 422)
	list := e.ok(e.do("GET", "/api/w/"+wid+"/questions", nil), 200).Body
	if list["total"] != float64(0) {
		t.Fatalf("validation must not persist a package; total = %v", list["total"])
	}
}

func TestQuestionImportCreatesInertDraft(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	pkg := map[string]any{
		"schemaVersion": "1.0.0", "id": "networking-001", "version": "1.0.0",
		"title": "HTTP errors while Pods run", "type": "troubleshooting", "difficulty": "medium",
		"description": "Investigate why a Service does not route requests.", "tags": []string{"networking", "services"},
		"collections": []string{"cka"}, "estimatedMinutes": 15, "points": 100,
		"setup": map[string]any{"steps": []any{map[string]any{"type": "shell", "command": "must-not-run-on-import"}}},
	}
	r := e.ok(e.do("POST", "/api/w/"+wid+"/questions/import", map[string]any{"package": pkg}), 201)
	question := r.Body["question"].(map[string]any)
	if question["status"] != "draft" {
		t.Fatalf("status = %v, want draft", question["status"])
	}
	if question["packageId"] != "networking-001" {
		t.Fatalf("packageId = %v", question["packageId"])
	}

	list := e.ok(e.do("GET", "/api/w/"+wid+"/questions?status=draft", nil), 200)
	if list.Body["total"] != float64(1) {
		t.Fatalf("total = %v, want 1", list.Body["total"])
	}
}

func TestQuestionImportRejectsInvalidPackage(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	r := e.ok(e.do("POST", "/api/w/"+wid+"/questions/import", map[string]any{"package": map[string]any{"schemaVersion": "1.0.0"}}), 422)
	if r.Body["error"] == nil {
		t.Fatalf("missing API error: %s", r.Raw)
	}
}

func TestStarterQuestionPackImportsIdempotentDrafts(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	starter, err := questionpkg.StarterPackages()
	if err != nil {
		t.Fatal(err)
	}
	want := float64(len(starter))
	first := e.ok(e.do("POST", "/api/w/"+wid+"/questions/starter-pack", map[string]any{}), 201)
	if first.Body["count"] != want || len(first.Body["imported"].([]any)) != len(starter) {
		t.Fatalf("unexpected starter-pack import result: %#v", first.Body)
	}
	list := e.ok(e.do("GET", "/api/w/"+wid+"/questions?status=draft&limit=100", nil), 200)
	if list.Body["total"] != want {
		t.Fatalf("draft total = %v, want %d", list.Body["total"], len(starter))
	}
	second := e.ok(e.do("POST", "/api/w/"+wid+"/questions/starter-pack", map[string]any{}), 201)
	if len(second.Body["imported"].([]any)) != 0 || len(second.Body["alreadyPresent"].([]any)) != len(starter) {
		t.Fatalf("repeat import was not idempotent: %#v", second.Body)
	}
}
