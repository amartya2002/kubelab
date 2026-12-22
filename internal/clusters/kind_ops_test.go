package clusters

import (
	"context"
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

type scriptedRunner struct {
	outputs map[string][]byte
	calls   [][]string
	input   []byte
}

func (r *scriptedRunner) Run(_ context.Context, binary string, args ...string) ([]byte, error) {
	call := append([]string{binary}, args...)
	r.calls = append(r.calls, call)
	return r.outputs[args[0]], nil
}

func (r *scriptedRunner) RunInput(_ context.Context, binary string, input []byte, args ...string) ([]byte, error) {
	r.input = append([]byte(nil), input...)
	return r.Run(context.Background(), binary, args...)
}

func TestKindOperationsRejectUnsafeNames(t *testing.T) {
	if err := validateName("bad/name"); err == nil {
		t.Fatal("expected invalid name")
	}
	if err := validateCreateConfig(CreateConfig{Name: "valid", Runtime: "unknown"}); err == nil {
		t.Fatal("expected invalid runtime")
	}
}

func TestKindDeleteIsRuntimeScopedAndIdempotent(t *testing.T) {
	runner := &scriptedRunner{outputs: map[string][]byte{"get": []byte("practice\nother\n")}}
	k := KindOperations{runner: runner}
	if err := k.Delete(context.Background(), "practice", RuntimeDocker); err != nil {
		t.Fatal(err)
	}
	want := [][]string{{"kind", "get", "clusters"}, {"kind", "delete", "cluster", "--name", "practice"}}
	if !reflect.DeepEqual(runner.calls, want) {
		t.Fatalf("commands = %#v, want %#v", runner.calls, want)
	}

	runner.calls = nil
	if err := k.Delete(context.Background(), "absent", RuntimeDocker); err != nil {
		t.Fatal(err)
	}
	if len(runner.calls) != 1 || !reflect.DeepEqual(runner.calls[0], []string{"kind", "get", "clusters"}) {
		t.Fatalf("missing cluster should be an idempotent no-op, calls = %#v", runner.calls)
	}
}

func TestCreateNamespaceSetsOwnershipLabelsAtomically(t *testing.T) {
	runner := &scriptedRunner{outputs: map[string][]byte{}}
	k := KindOperations{runner: runner}
	if err := k.CreateNamespace(context.Background(), "kind-practice", "kl-123", "lab_123"); err != nil {
		t.Fatal(err)
	}
	want := [][]string{{"kubectl", "--context", "kind-practice", "create", "--filename", "-"}}
	if !reflect.DeepEqual(runner.calls, want) {
		t.Fatalf("commands = %#v, want %#v", runner.calls, want)
	}
	var namespace map[string]any
	if err := json.Unmarshal(runner.input, &namespace); err != nil {
		t.Fatalf("namespace stdin is invalid: %v", err)
	}
	metadata := namespace["metadata"].(map[string]any)
	labels := metadata["labels"].(map[string]any)
	if metadata["name"] != "kl-123" || labels["kubelab.dev/session"] != "lab-123" || labels["kubelab.dev/managed"] != "true" {
		t.Fatalf("unexpected namespace ownership manifest: %#v", namespace)
	}
}

func TestApplyLabManifestsScopesAndLabelsWorkloads(t *testing.T) {
	runner := &scriptedRunner{outputs: map[string][]byte{}}
	k := NewKindOperationsWithRunner(runner)
	manifest := "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: app\n  namespace: default\ndata:\n  mode: test\n"
	if err := k.ApplyLabManifests(context.Background(), "kind-local", "kl-lab123", "lab_123", []string{manifest}); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(runner.calls, [][]string{{"kubectl", "--context", "kind-local", "--namespace", "kl-lab123", "apply", "--filename", "-"}}) {
		t.Fatalf("apply commands = %#v", runner.calls)
	}
	var got map[string]any
	if err := json.Unmarshal(runner.input, &got); err != nil {
		t.Fatalf("apply stdin was not JSON YAML: %v", err)
	}
	metadata := got["metadata"].(map[string]any)
	if metadata["namespace"] != "kl-lab123" {
		t.Fatalf("namespace was not forced to session namespace: %#v", metadata)
	}
	labels := metadata["labels"].(map[string]any)
	if labels["kubelab.dev/managed"] != "true" || labels["kubelab.dev/session"] != "lab-123" {
		t.Fatalf("ownership labels missing: %#v", labels)
	}
}

func TestApplyLabManifestsSeparatesDocumentsOnNewLines(t *testing.T) {
	runner := &scriptedRunner{outputs: map[string][]byte{}}
	k := NewKindOperationsWithRunner(runner)
	manifests := []string{
		"apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: one\ndata:\n  value: one\n",
		"apiVersion: v1\nkind: Service\nmetadata:\n  name: two\nspec:\n  ports:\n  - port: 80\n",
		"apiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata:\n  name: three\nspec:\n  podSelector: {}\n  policyTypes: [Ingress]\n  ingress: []\n",
	}
	if err := k.ApplyLabManifests(context.Background(), "kind-local", "kl-lab123", "lab_123", manifests); err != nil {
		t.Fatal(err)
	}
	if got := strings.Count(string(runner.input), "\n---\n"); got != len(manifests)-1 {
		t.Fatalf("manifest stream contains %d proper YAML document separators, want %d: %s", got, len(manifests)-1, runner.input)
	}
}

func TestPrepareLabManifestsRejectsClusterScopedAndHostAccess(t *testing.T) {
	cases := []string{
		"apiVersion: v1\nkind: Namespace\nmetadata:\n  name: outside\n",
		"apiVersion: v1\nkind: Pod\nmetadata:\n  name: escape\nspec:\n  hostNetwork: true\n",
		"apiVersion: v1\nkind: Pod\nmetadata:\n  name: escape\nspec:\n  volumes:\n  - name: host\n    hostPath:\n      path: /\n",
	}
	for _, manifest := range cases {
		if _, err := prepareLabManifests("kl-lab123", "lab_123", []string{manifest}); err == nil {
			t.Fatalf("unsafe manifest accepted: %s", manifest)
		}
	}
}

func TestPrepareLabManifestsAllowsHardeningAndIdentityObjects(t *testing.T) {
	allowed := []string{
		"apiVersion: v1\nkind: Pod\nmetadata:\n  name: hardened\nspec:\n  containers:\n  - name: c\n    image: busybox\n    securityContext:\n      privileged: false\n      allowPrivilegeEscalation: false\n      capabilities:\n        drop: [ALL]\n",
		"apiVersion: v1\nkind: ServiceAccount\nmetadata:\n  name: reader\n",
		"apiVersion: rbac.authorization.k8s.io/v1\nkind: Role\nmetadata:\n  name: pod-reader\nrules:\n- apiGroups: ['']\n  resources: [pods]\n  verbs: [get, list]\n",
		"apiVersion: rbac.authorization.k8s.io/v1\nkind: RoleBinding\nmetadata:\n  name: rb\nroleRef:\n  apiGroup: rbac.authorization.k8s.io\n  kind: Role\n  name: pod-reader\nsubjects:\n- kind: ServiceAccount\n  name: reader\n",
		"apiVersion: v1\nkind: LimitRange\nmetadata:\n  name: lr\nspec:\n  limits:\n  - type: Container\n    default:\n      cpu: 100m\n",
		"apiVersion: autoscaling/v2\nkind: HorizontalPodAutoscaler\nmetadata:\n  name: h\nspec:\n  scaleTargetRef:\n    apiVersion: apps/v1\n    kind: Deployment\n    name: d\n  minReplicas: 1\n  maxReplicas: 2\n",
	}
	for _, manifest := range allowed {
		if _, err := prepareLabManifests("kl-lab123", "lab_123", []string{manifest}); err != nil {
			t.Fatalf("safe manifest rejected: %v\n%s", err, manifest)
		}
	}
	blocked := []string{
		"apiVersion: v1\nkind: Pod\nmetadata:\n  name: p\nspec:\n  containers:\n  - name: c\n    image: busybox\n    securityContext:\n      privileged: true\n",
		"apiVersion: v1\nkind: Pod\nmetadata:\n  name: p\nspec:\n  containers:\n  - name: c\n    image: busybox\n    securityContext:\n      allowPrivilegeEscalation: true\n",
		"apiVersion: v1\nkind: Pod\nmetadata:\n  name: p\nspec:\n  containers:\n  - name: c\n    image: busybox\n    securityContext:\n      capabilities:\n        add: [SYS_ADMIN]\n",
		"apiVersion: v1\nkind: Pod\nmetadata:\n  name: p\nspec:\n  containers:\n  - name: c\n    image: busybox\n    ports:\n    - containerPort: 80\n      hostPort: 80\n",
		"apiVersion: rbac.authorization.k8s.io/v1\nkind: ClusterRole\nmetadata:\n  name: x\nrules: []\n",
	}
	for _, manifest := range blocked {
		if _, err := prepareLabManifests("kl-lab123", "lab_123", []string{manifest}); err == nil {
			t.Fatalf("unsafe manifest accepted: %s", manifest)
		}
	}
}

func TestKindOperationsHealthAgainstDisposableCluster(t *testing.T) {
	name := "kubelab-integration-20261126"
	ok, err := NewKindOperations().Health(context.Background(), name)
	if err != nil {
		t.Fatal(err)
	}
	if !ok {
		t.Fatalf("cluster %q is not healthy", name)
	}
}

func TestKindOperationsRetrievesKubeconfigWithoutChangingDefaultContext(t *testing.T) {
	cluster, err := NewKindOperations().inspect(context.Background(), "kubelab-integration-20261126", RuntimePodman)
	if err != nil {
		t.Fatal(err)
	}
	if cluster.Context != "kind-kubelab-integration-20261126" || len(cluster.Kubeconfig) == 0 {
		t.Fatalf("unexpected cluster metadata: %#v", cluster)
	}
}

func TestKindOperationsCreatesAndDeletesOwnedNamespace(t *testing.T) {
	name := "kubelab-lab-proof"
	k := NewKindOperations()
	if err := k.CreateNamespace(context.Background(), "kind-kubelab-integration-20261126", name, "lab_01testsession"); err != nil {
		t.Fatal(err)
	}
	manifest := "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: owned-proof\ndata:\n  status: applied\n"
	if err := k.ApplyLabManifests(context.Background(), "kind-kubelab-integration-20261126", name, "lab_01testsession", []string{manifest}); err != nil {
		_ = k.DeleteNamespace(context.Background(), "kind-kubelab-integration-20261126", name)
		t.Fatal(err)
	}
	if err := k.DeleteNamespace(context.Background(), "kind-kubelab-integration-20261126", name); err != nil {
		t.Fatal(err)
	}
}
