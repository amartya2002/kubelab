package api_test

import (
	"strings"
	"testing"

	"github.com/psylog/relay/internal/store"
)

func TestClusterDeleteRejectsUnknownRuntime(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	me := e.ok(e.do("GET", "/api/auth/me", nil), 200).Body["user"].(map[string]any)
	row, err := e.db.W.CreateClusterConnection(t.Context(), store.CreateClusterConnectionParams{
		ID: "clu_old", WorkspaceID: wid, Name: "old-kind", ProviderID: "kind", SafetyClass: "disposable",
		ContextName: "kind-old-kind", Endpoint: "kind://old-kind", CreatedBy: me["id"].(string), Runtime: "",
	})
	if err != nil {
		t.Fatal(err)
	}
	e.ok(e.do("DELETE", "/api/w/"+wid+"/clusters/"+row.ID, nil), 422)
	listed := e.ok(e.do("GET", "/api/w/"+wid+"/clusters", nil), 200).Body["items"].([]any)
	if len(listed) != 1 {
		t.Fatalf("cluster with unknown runtime should remain listed, got %d rows", len(listed))
	}
}

func TestClusterDeleteRejectsOpenLabSession(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	user := e.ok(e.do("GET", "/api/auth/me", nil), 200).Body["user"].(map[string]any)
	question := e.create("/api/w/"+wid+"/questions/import", map[string]any{"package": map[string]any{
		"schemaVersion": "1.0.0", "id": "cluster-delete-check", "version": "1.0.0", "title": "Delete guard test",
		"type": "troubleshooting", "difficulty": "easy", "description": "Used to verify cluster deletion guards.",
	}})["question"].(map[string]any)
	cluster, err := e.db.W.CreateClusterConnection(t.Context(), store.CreateClusterConnectionParams{
		ID: "clu_active", WorkspaceID: wid, Name: "active-kind", ProviderID: "kind", SafetyClass: "disposable",
		ContextName: "kind-active-kind", Endpoint: "kind://active-kind", CreatedBy: user["id"].(string), Runtime: "podman",
	})
	if err != nil {
		t.Fatal(err)
	}
	clusterID := cluster.ID
	_, err = e.db.W.CreateLabSession(t.Context(), store.CreateLabSessionParams{
		ID: "lab_active", WorkspaceID: wid, QuestionID: question["id"].(string), ClusterConnectionID: &clusterID,
		Namespace: "kl-active", Status: "CREATED", CreatedBy: user["id"].(string),
	})
	if err != nil {
		t.Fatal(err)
	}
	e.ok(e.do("DELETE", "/api/w/"+wid+"/clusters/"+cluster.ID, nil), 409)
	listed := e.ok(e.do("GET", "/api/w/"+wid+"/clusters", nil), 200).Body["items"].([]any)
	if len(listed) != 1 {
		t.Fatalf("cluster with an open lab must remain listed, got %d rows", len(listed))
	}
}

func TestClusterReservedForDeletionCannotStartLab(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	user := e.ok(e.do("GET", "/api/auth/me", nil), 200).Body["user"].(map[string]any)
	question := e.create("/api/w/"+wid+"/questions/import", map[string]any{"package": map[string]any{
		"schemaVersion": "1.0.0", "id": "deletion-race-check", "version": "1.0.0", "title": "Deletion race test",
		"type": "troubleshooting", "difficulty": "easy", "description": "Used to verify the cluster deletion reservation.",
	}})["question"].(map[string]any)
	cluster, err := e.db.W.CreateClusterConnection(t.Context(), store.CreateClusterConnectionParams{
		ID: "clu_reserved", WorkspaceID: wid, Name: "reserved-kind", ProviderID: "kind", SafetyClass: "disposable",
		ContextName: "kind-reserved-kind", Endpoint: "kind://reserved-kind", CreatedBy: user["id"].(string), Runtime: "podman",
	})
	if err != nil {
		t.Fatal(err)
	}
	reserved, err := e.db.W.BeginClusterConnectionDeletion(t.Context(), store.BeginClusterConnectionDeletionParams{WorkspaceID: wid, ID: cluster.ID})
	if err != nil || reserved.Status != "deleting" {
		t.Fatalf("cluster reservation = %#v, err = %v", reserved, err)
	}
	e.ok(e.do("POST", "/api/w/"+wid+"/labs", map[string]any{"questionId": question["id"], "clusterConnectionId": cluster.ID}), 404)
}

func TestLabInitializationAppliesManifestInsideOwnedNamespace(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	user := e.ok(e.do("GET", "/api/auth/me", nil), 200).Body["user"].(map[string]any)
	question := e.create("/api/w/"+wid+"/questions/import", map[string]any{"package": map[string]any{
		"schemaVersion": "1.0.0", "id": "manifest-lab", "version": "1.0.0", "title": "Manifest lab test",
		"type": "troubleshooting", "difficulty": "easy", "description": "Creates a namespaced ConfigMap.",
		"setup": map[string]any{"manifests": []any{map[string]any{"content": "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: target\ndata:\n  state: broken\n"}}},
	}})["question"].(map[string]any)
	cluster, err := e.db.W.CreateClusterConnection(t.Context(), store.CreateClusterConnectionParams{
		ID: "clu_labsetup", WorkspaceID: wid, Name: "lab-setup", ProviderID: "kind", SafetyClass: "disposable",
		ContextName: "kind-lab-setup", Endpoint: "kind://lab-setup", CreatedBy: user["id"].(string), Runtime: "podman",
	})
	if err != nil {
		t.Fatal(err)
	}
	clusterID := cluster.ID
	session, err := e.db.W.CreateLabSession(t.Context(), store.CreateLabSessionParams{
		ID: "lab_manifest1", WorkspaceID: wid, QuestionID: question["id"].(string), ClusterConnectionID: &clusterID,
		Namespace: "kl-manifest1", Status: "CREATED", CreatedBy: user["id"].(string),
	})
	if err != nil {
		t.Fatal(err)
	}
	response := e.ok(e.do("POST", "/api/w/"+wid+"/labs/"+session.ID+"/initialize", map[string]any{}), 201)
	lab := response.Body["lab"].(map[string]any)
	if lab["status"] != "CREATED" || lab["setupAppliedAt"] == nil {
		t.Fatalf("applied manifests should be recorded without claiming READY: %#v", lab)
	}
	if got := strings.Join(e.kindRunner.args, " "); got != "kubectl --context kind-lab-setup --namespace kl-manifest1 apply --filename -" {
		t.Fatalf("unexpected apply invocation: %s", got)
	}
	if !strings.Contains(string(e.kindRunner.input), `"namespace":"kl-manifest1"`) || !strings.Contains(string(e.kindRunner.input), `"kubelab.dev/session":"lab-manifest1"`) {
		t.Fatalf("applied manifest lacks forced namespace/ownership: %s", e.kindRunner.input)
	}
	firstArgs := strings.Join(e.kindRunner.args, " ")
	idempotent := e.ok(e.do("POST", "/api/w/"+wid+"/labs/"+session.ID+"/initialize", map[string]any{}), 201)
	if idempotent.Body["alreadyInitialized"] != true || strings.Join(e.kindRunner.args, " ") != firstArgs {
		t.Fatalf("repeat initialization should not reapply manifests: %#v, command=%v", idempotent.Body, e.kindRunner.args)
	}
}

func TestLabInitializationRejectsQuestionWithoutManifests(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	user := e.ok(e.do("GET", "/api/auth/me", nil), 200).Body["user"].(map[string]any)
	question := e.create("/api/w/"+wid+"/questions/import", map[string]any{"package": map[string]any{
		"schemaVersion": "1.0.0", "id": "no-setup", "version": "1.0.0", "title": "Metadata only test",
		"type": "troubleshooting", "difficulty": "easy", "description": "No runnable setup.",
	}})["question"].(map[string]any)
	cluster, err := e.db.W.CreateClusterConnection(t.Context(), store.CreateClusterConnectionParams{
		ID: "clu_nosetup", WorkspaceID: wid, Name: "no-setup", ProviderID: "kind", SafetyClass: "disposable",
		ContextName: "kind-no-setup", Endpoint: "kind://no-setup", CreatedBy: user["id"].(string), Runtime: "podman",
	})
	if err != nil {
		t.Fatal(err)
	}
	clusterID := cluster.ID
	session, err := e.db.W.CreateLabSession(t.Context(), store.CreateLabSessionParams{
		ID: "lab_nosetup", WorkspaceID: wid, QuestionID: question["id"].(string), ClusterConnectionID: &clusterID,
		Namespace: "kl-nosetup", Status: "CREATED", CreatedBy: user["id"].(string),
	})
	if err != nil {
		t.Fatal(err)
	}
	e.ok(e.do("POST", "/api/w/"+wid+"/labs/"+session.ID+"/initialize", map[string]any{}), 422)
	current, err := e.db.W.GetLabSession(t.Context(), store.GetLabSessionParams{WorkspaceID: wid, ID: session.ID})
	if err != nil || current.Status != "CREATED" {
		t.Fatalf("unrunnable package should leave session CREATED, got %q (%v)", current.Status, err)
	}
}

func TestLabResourceInspectionIsNamespaceScoped(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	user := e.ok(e.do("GET", "/api/auth/me", nil), 200).Body["user"].(map[string]any)
	question := e.create("/api/w/"+wid+"/questions/import", map[string]any{"package": map[string]any{
		"schemaVersion": "1.0.0", "id": "inspect-lab", "version": "1.0.0", "title": "Inspect lab test",
		"type": "troubleshooting", "difficulty": "easy", "description": "Lists lab resources.",
	}})["question"].(map[string]any)
	cluster, err := e.db.W.CreateClusterConnection(t.Context(), store.CreateClusterConnectionParams{
		ID: "clu_inspect", WorkspaceID: wid, Name: "inspect", ProviderID: "kind", SafetyClass: "disposable",
		ContextName: "kind-inspect", Endpoint: "kind://inspect", CreatedBy: user["id"].(string), Runtime: "podman",
	})
	if err != nil {
		t.Fatal(err)
	}
	clusterID := cluster.ID
	session, err := e.db.W.CreateLabSession(t.Context(), store.CreateLabSessionParams{
		ID: "lab_inspect", WorkspaceID: wid, QuestionID: question["id"].(string), ClusterConnectionID: &clusterID,
		Namespace: "kl-inspect", Status: "READY", CreatedBy: user["id"].(string),
	})
	if err != nil {
		t.Fatal(err)
	}
	e.kindRunner.output = []byte(`{"items":[{"apiVersion":"v1","kind":"ConfigMap","metadata":{"name":"target","namespace":"kl-inspect"}}]}`)
	response := e.ok(e.do("GET", "/api/w/"+wid+"/labs/"+session.ID+"/resources", nil), 200)
	if response.Body["namespace"] != "kl-inspect" || len(response.Body["items"].([]any)) != 1 {
		t.Fatalf("unexpected resource response: %#v", response.Body)
	}
	if got := strings.Join(e.kindRunner.args, " "); !strings.Contains(got, "--namespace kl-inspect get pods,deployments") || strings.Contains(got, "secrets") {
		t.Fatalf("resource command escaped lab scope or queried secrets: %s", got)
	}
}
