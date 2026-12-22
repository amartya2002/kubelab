package clusters

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"regexp"
	"strings"

	"go.yaml.in/yaml/v3"
)

const maxLabManifestBytes = 1 << 20

// ApplyLabManifests validates and applies a restricted set of namespaced workload objects.
// It intentionally does not accept scripts or cluster-scoped resources.
func (k KindOperations) ApplyLabManifests(ctx context.Context, kubeContext, namespace, sessionID string, manifests []string) error {
	if strings.TrimSpace(kubeContext) == "" || !clusterNamePattern.MatchString(namespace) || !regexpSessionID.MatchString(sessionID) {
		return fmt.Errorf("invalid context or lab ownership identifiers")
	}
	docs, err := prepareLabManifests(namespace, sessionID, manifests)
	if err != nil {
		return err
	}
	if len(docs) == 0 {
		return fmt.Errorf("question setup must include at least one manifest")
	}
	input := []byte(strings.Join(docs, "\n---\n"))
	output, err := k.runner.RunInput(ctx, "kubectl", input, "--context", kubeContext, "--namespace", namespace, "apply", "--filename", "-")
	if err != nil {
		return commandError("apply lab manifests", output, err)
	}
	return nil
}

var regexpSessionID = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,80}$`)

var labManifestAPIVersions = map[string]string{
	"ConfigMap": "v1", "Service": "v1", "Pod": "v1", "ResourceQuota": "v1",
	"Deployment": "apps/v1", "StatefulSet": "apps/v1", "DaemonSet": "apps/v1",
	"Job": "batch/v1", "CronJob": "batch/v1", "PodDisruptionBudget": "policy/v1",
	"Ingress": "networking.k8s.io/v1", "NetworkPolicy": "networking.k8s.io/v1",
	"PersistentVolumeClaim": "v1",
	// Namespaced identity, access and policy objects used by RBAC, quota and autoscaling labs.
	"ServiceAccount": "v1", "Secret": "v1", "LimitRange": "v1", "ReplicaSet": "apps/v1",
	"Role": "rbac.authorization.k8s.io/v1", "RoleBinding": "rbac.authorization.k8s.io/v1",
	"HorizontalPodAutoscaler": "autoscaling/v2",
}

func prepareLabManifests(namespace, sessionID string, manifests []string) ([]string, error) {
	total := 0
	docCount := 0
	var result []string
	for i, content := range manifests {
		total += len(content)
		if total > maxLabManifestBytes {
			return nil, fmt.Errorf("lab manifests exceed the 1 MiB limit")
		}
		decoder := yaml.NewDecoder(strings.NewReader(content))
		for docNumber := 1; ; docNumber++ {
			var object map[string]any
			err := decoder.Decode(&object)
			if err == io.EOF {
				break
			}
			if err != nil {
				return nil, fmt.Errorf("manifest %d document %d: invalid YAML: %w", i+1, docNumber, err)
			}
			if len(object) == 0 {
				continue
			}
			docCount++
			if docCount > 128 {
				return nil, fmt.Errorf("lab setup may contain at most 128 Kubernetes objects")
			}
			kind, _ := object["kind"].(string)
			apiVersion, _ := object["apiVersion"].(string)
			if expected, allowed := labManifestAPIVersions[kind]; !allowed || apiVersion != expected {
				return nil, fmt.Errorf("manifest %d document %d: resource kind %q is not allowed in a lab", i+1, docNumber, kind)
			}
			metadata, ok := object["metadata"].(map[string]any)
			if !ok {
				return nil, fmt.Errorf("manifest %d document %d: metadata must be an object", i+1, docNumber)
			}
			if name, _ := metadata["name"].(string); strings.TrimSpace(name) == "" {
				return nil, fmt.Errorf("manifest %d document %d: metadata.name is required", i+1, docNumber)
			}
			if generated, ok := metadata["generateName"]; ok && generated != nil {
				return nil, fmt.Errorf("manifest %d document %d: generateName is not allowed", i+1, docNumber)
			}
			metadata["namespace"] = namespace
			labels, ok := metadata["labels"].(map[string]any)
			if !ok {
				labels = map[string]any{}
			}
			labels["kubelab.dev/managed"] = "true"
			labels["kubelab.dev/session"] = strings.ReplaceAll(sessionID, "_", "-")
			metadata["labels"] = labels
			if unsafeLabField(object) {
				return nil, fmt.Errorf("manifest %d document %d: privileged host access fields are not allowed", i+1, docNumber)
			}
			encoded, err := json.Marshal(object)
			if err != nil {
				return nil, fmt.Errorf("manifest %d document %d: encode: %w", i+1, docNumber, err)
			}
			result = append(result, string(encoded))
		}
	}
	return result, nil
}

// unsafeLabField reports host-privilege settings. Keys that only matter when enabled
// (privileged, hostNetwork, allowPrivilegeEscalation...) are rejected only when set to a
// truthy value, so hardening labs may state `allowPrivilegeEscalation: false`.
func unsafeLabField(value any) bool {
	switch typed := value.(type) {
	case map[string]any:
		for key, child := range typed {
			switch key {
			case "hostPath", "procMount":
				return true
			case "hostNetwork", "hostPID", "hostIPC", "privileged", "allowPrivilegeEscalation":
				if enabled, _ := child.(bool); enabled {
					return true
				}
			case "hostPort":
				if port, ok := child.(int); ok && port != 0 {
					return true
				}
				if port, ok := child.(float64); ok && port != 0 {
					return true
				}
			case "capabilities":
				if caps, ok := child.(map[string]any); ok {
					if added, _ := caps["add"].([]any); len(added) > 0 {
						return true
					}
				}
			}
			if unsafeLabField(child) {
				return true
			}
		}
	case []any:
		for _, child := range typed {
			if unsafeLabField(child) {
				return true
			}
		}
	}
	return false
}
