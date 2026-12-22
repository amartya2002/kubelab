package clusters

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
)

func (k KindOperations) ListLabResources(ctx context.Context, kubeContext, namespace string) ([]json.RawMessage, error) {
	if strings.TrimSpace(kubeContext) == "" || !clusterNamePattern.MatchString(namespace) {
		return nil, fmt.Errorf("invalid context or lab namespace")
	}
	resourceTypes := "pods,deployments,replicasets,statefulsets,daemonsets,jobs,cronjobs,services,endpoints,configmaps,persistentvolumeclaims,ingresses,networkpolicies,serviceaccounts,roles,rolebindings,resourcequotas,limitranges,horizontalpodautoscalers,events"
	output, err := k.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "get", resourceTypes, "--output", "json")
	if err != nil {
		return nil, commandError("list lab resources", output, err)
	}
	if len(output) > 4<<20 {
		return nil, fmt.Errorf("lab resource response exceeds the 4 MiB limit")
	}
	var list struct {
		Items []json.RawMessage `json:"items"`
	}
	if err := json.Unmarshal(output, &list); err != nil {
		return nil, fmt.Errorf("decode lab resources: %w", err)
	}
	if len(list.Items) > 1000 {
		return nil, fmt.Errorf("lab contains more than 1000 listed resources")
	}
	return list.Items, nil
}

func (k KindOperations) CreateNamespace(ctx context.Context, kubeContext, namespace, sessionID string) error {
	if !clusterNamePattern.MatchString(namespace) || !regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,80}$`).MatchString(sessionID) {
		return fmt.Errorf("invalid lab namespace or session identifier")
	}
	if strings.TrimSpace(kubeContext) == "" {
		return fmt.Errorf("a Kubernetes context is required")
	}
	manifest, err := json.Marshal(map[string]any{
		"apiVersion": "v1", "kind": "Namespace",
		"metadata": map[string]any{
			"name": namespace,
			"labels": map[string]string{
				"kubelab.dev/session": strings.ReplaceAll(sessionID, "_", "-"),
				"kubelab.dev/managed": "true",
			},
		},
	})
	if err != nil {
		return fmt.Errorf("encode owned namespace: %w", err)
	}
	output, err := k.runner.RunInput(ctx, "kubectl", manifest, "--context", kubeContext, "create", "--filename", "-")
	if err != nil {
		return commandError("create owned lab namespace", output, err)
	}
	return nil
}

func (k KindOperations) DeleteNamespace(ctx context.Context, kubeContext, namespace string) error {
	if !clusterNamePattern.MatchString(namespace) || strings.TrimSpace(kubeContext) == "" {
		return fmt.Errorf("invalid Kubernetes context or namespace")
	}
	output, err := k.runner.Run(ctx, "kubectl", "--context", kubeContext, "delete", "namespace", namespace, "--ignore-not-found=true", "--wait=false")
	if err != nil {
		return commandError("delete lab namespace", output, err)
	}
	return nil
}
