package clusters

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/psylog/relay/internal/questions"
)

// TestStarterScenariosAgainstLiveKind is opt-in because it mutates a disposable cluster and
// pulls scenario images. Run it with KUBELAB_TEST_KIND_CONTEXT set to an isolated Kind context.
func TestStarterScenariosAgainstLiveKind(t *testing.T) {
	kubeContext := os.Getenv("KUBELAB_TEST_KIND_CONTEXT")
	if kubeContext == "" {
		t.Skip("set KUBELAB_TEST_KIND_CONTEXT to an isolated disposable Kind context")
	}
	packages, err := questions.StarterPackages()
	if err != nil {
		t.Fatal(err)
	}
	kind := NewKindOperations()
	verifiedScenarios := map[string]bool{
		"http-502-ingress-wrong-backend": true, "http-502-listener-port-mismatch": true,
		"http-502-target-port-mismatch": true, "http-503-network-policy-deny": true,
		"http-503-readiness-probe-failure": true, "http-503-service-selector-mismatch": true,
		"http-504-slow-upstream-timeout": true,
	}
	stamp := time.Now().UnixNano() % 1000000000
	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Minute)
	defer cancel()
	for index, pkg := range packages {
		if !verifiedScenarios[pkg.ID] {
			continue
		}
		var setup struct {
			Manifests []struct {
				Content string `json:"content"`
			} `json:"manifests"`
		}
		var body struct {
			Setup json.RawMessage `json:"setup"`
		}
		if err := json.Unmarshal(pkg.Raw, &body); err != nil {
			t.Fatalf("decode package %s: %v", pkg.ID, err)
		}
		if len(body.Setup) == 0 || string(body.Setup) == "null" {
			continue
		}
		if err := json.Unmarshal(body.Setup, &setup); err != nil {
			t.Fatalf("decode setup %s: %v", pkg.ID, err)
		}
		if len(setup.Manifests) == 0 {
			continue
		}
		t.Run(pkg.ID, func(t *testing.T) {
			namespace := fmt.Sprintf("kl-st-%d-%d", stamp, index)
			sessionID := fmt.Sprintf("lab_starter_%d_%d", stamp, index)
			if err := kind.CreateNamespace(ctx, kubeContext, namespace, sessionID); err != nil {
				t.Fatal(err)
			}
			defer func() {
				cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 90*time.Second)
				defer cleanupCancel()
				if err := kind.DeleteNamespace(cleanupCtx, kubeContext, namespace); err != nil {
					t.Errorf("delete test namespace %s: %v", namespace, err)
					return
				}
				if err := waitForNamespaceDeletion(cleanupCtx, kind, kubeContext, namespace); err != nil {
					t.Errorf("wait for test namespace %s cleanup: %v", namespace, err)
				}
			}()
			manifests := make([]string, 0, len(setup.Manifests))
			for _, item := range setup.Manifests {
				manifests = append(manifests, item.Content)
			}
			if err := kind.ApplyLabManifests(ctx, kubeContext, namespace, sessionID, manifests); err != nil {
				t.Fatalf("apply scenario setup: %v", err)
			}
			if err := waitForPodPhase(ctx, kind, kubeContext, namespace, "Running"); err != nil {
				t.Fatalf("wait for scenario pod: %v", err)
			}
			if pkg.ID != "http-503-readiness-probe-failure" {
				if err := waitForPodReady(ctx, kind, kubeContext, namespace); err != nil {
					t.Fatalf("wait for scenario container readiness: %v", err)
				}
			}
			switch pkg.ID {
			case "http-502-target-port-mismatch":
				if err := waitForEndpointPort(ctx, kind, kubeContext, namespace, 8080); err != nil {
					t.Fatalf("broken Service targetPort was not reflected in EndpointSlice: %v", err)
				}
				if output, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "exec", "deployment/web", "--", "wget", "-qO-", "-T", "3", "http://web"); err == nil {
					t.Fatalf("request unexpectedly succeeded through broken Service: %q", output)
				}
				patchServicePort(t, ctx, kind, kubeContext, namespace, 80)
				if err := waitForEndpointPort(ctx, kind, kubeContext, namespace, 80); err != nil {
					t.Fatalf("Service targetPort repair was not reflected in EndpointSlice: %v", err)
				}
				output, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "exec", "deployment/web", "--", "wget", "-qO-", "-T", "5", "http://web")
				if err != nil || !strings.Contains(string(output), "Welcome to nginx!") {
					t.Fatalf("repaired Service request failed: output=%q err=%v", output, err)
				}
			case "http-503-service-selector-mismatch":
				present, addresses, err := endpointAddressesRaw(ctx, kind, kubeContext, namespace)
				if err != nil {
					t.Fatalf("read broken selector EndpointSlice: %v", err)
				}
				if !present || len(addresses) != 0 {
					t.Fatalf("broken selector produced endpoints: %v", addresses)
				}
				if _, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "patch", "service", "web", "--type=merge", "--patch", `{"spec":{"selector":{"app":"web"}}}`); err != nil {
					t.Fatalf("repair Service selector: %v", err)
				}
				if err := waitForEndpointAddressCount(ctx, kind, kubeContext, namespace, 1); err != nil {
					t.Fatalf("selector repair did not produce one endpoint: %v", err)
				}
			case "http-503-readiness-probe-failure":
				ready := podReady(t, ctx, kind, kubeContext, namespace)
				if ready {
					t.Fatal("Pod unexpectedly Ready with the intentionally failing /ready probe")
				}
				patch := `[{"op":"replace","path":"/spec/template/spec/containers/0/readinessProbe/httpGet/path","value":"/"}]`
				if _, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "patch", "deployment", "web", "--type=json", "--patch", patch); err != nil {
					t.Fatalf("repair readiness probe: %v", err)
				}
				if err := waitForPodReady(ctx, kind, kubeContext, namespace); err != nil {
					t.Fatalf("wait for readiness repair: %v", err)
				}
			case "http-503-network-policy-deny":
				policies, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "get", "networkpolicy", "deny-web-ingress", "-o", "json")
				if err != nil {
					t.Fatalf("read NetworkPolicy: %s: %v", policies, err)
				}
				var policy struct {
					Spec struct {
						Ingress []json.RawMessage `json:"ingress"`
					} `json:"spec"`
				}
				if err := json.Unmarshal(policies, &policy); err != nil || len(policy.Spec.Ingress) != 0 {
					t.Fatalf("expected deny-all ingress policy, decoded=%#v err=%v", policy.Spec.Ingress, err)
				}
				t.Log("deny policy is installed; live traffic enforcement depends on a NetworkPolicy-capable CNI")
			case "http-502-ingress-wrong-backend":
				ingressOutput, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "get", "ingress", "web", "-o", "json")
				if err != nil {
					t.Fatalf("read Ingress: %s: %v", ingressOutput, err)
				}
				var ingress struct {
					Spec struct {
						Rules []struct {
							HTTP struct {
								Paths []struct {
									Backend struct {
										Service struct {
											Name string `json:"name"`
										} `json:"service"`
									} `json:"backend"`
								} `json:"paths"`
							} `json:"http"`
						} `json:"rules"`
					} `json:"spec"`
				}
				if err := json.Unmarshal(ingressOutput, &ingress); err != nil || len(ingress.Spec.Rules) == 0 || len(ingress.Spec.Rules[0].HTTP.Paths) == 0 || ingress.Spec.Rules[0].HTTP.Paths[0].Backend.Service.Name != "web-missing" {
					t.Fatalf("expected Ingress backend web-missing, got %s (decode error %v)", ingressOutput, err)
				}
				classes, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "get", "ingressclass", "-o", "name")
				if err != nil {
					t.Fatalf("read IngressClasses: %v", err)
				}
				if strings.TrimSpace(string(classes)) == "" {
					t.Log("Ingress object is accepted, but no controller is installed; routed HTTP symptom cannot be verified on this cluster")
				}
			case "http-502-listener-port-mismatch":
				output, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "exec", "deployment/web", "--", "python", "-c", "import socket; a=socket.socket(); a.settimeout(2); print(a.connect_ex(('127.0.0.1',8081))); b=socket.socket(); b.settimeout(2); print(b.connect_ex(('127.0.0.1',80)))")
				if err != nil {
					t.Fatalf("probe application listeners: %v", err)
				}
				if strings.TrimSpace(string(output)) != "0\n111" && strings.TrimSpace(string(output)) != "0\n61" {
					t.Fatalf("listener probe output = %q; expected port 8081 open and port 80 closed", output)
				}
				patchServicePort(t, ctx, kind, kubeContext, namespace, 8081)
				if err := waitForEndpointPort(ctx, kind, kubeContext, namespace, 8081); err != nil {
					t.Fatalf("Service targetPort repair was not reflected in EndpointSlice: %v", err)
				}
				output, err = kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "exec", "deployment/web", "--", "python", "-c", "import socket; s=socket.create_connection(('web',80),timeout=5); s.sendall(b'GET / HTTP/1.0\\r\\nHost: web\\r\\n\\r\\n'); print(s.recv(4096).decode())")
				if err != nil || !strings.Contains(string(output), "200 OK") || !strings.Contains(string(output), "app on 8081") {
					t.Fatalf("request through repaired Service failed: output=%q err=%v", output, err)
				}
			case "http-504-slow-upstream-timeout":
				output, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "exec", "deployment/web", "--", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080',timeout=2)")
				if err == nil || !strings.Contains(strings.ToLower(string(output)+err.Error()), "timed out") {
					t.Fatalf("2-second request did not reproduce a client timeout: output=%q err=%v", output, err)
				}
				output, err = kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "exec", "deployment/web", "--", "python", "-c", "import urllib.request; r=urllib.request.urlopen('http://127.0.0.1:8080',timeout=10); print(r.status, r.read().decode().strip())")
				if err != nil || !strings.Contains(string(output), "200 slow response") {
					t.Fatalf("long-deadline upstream request failed: output=%q err=%v", output, err)
				}
			}
		})
	}
}

func waitForPodPhase(ctx context.Context, kind KindOperations, kubeContext, namespace, phase string) error {
	return poll(ctx, func() (bool, error) {
		output, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "get", "pods", "-o", "json")
		if err != nil {
			return false, err
		}
		var pods struct {
			Items []struct {
				Status struct {
					Phase string `json:"phase"`
				} `json:"status"`
			} `json:"items"`
		}
		if err := json.Unmarshal(output, &pods); err != nil {
			return false, err
		}
		for _, pod := range pods.Items {
			if pod.Status.Phase == phase {
				return true, nil
			}
		}
		return false, nil
	})
}

func waitForPodReady(ctx context.Context, kind KindOperations, kubeContext, namespace string) error {
	return poll(ctx, func() (bool, error) { return podReadyRaw(ctx, kind, kubeContext, namespace) })
}

func waitForNamespaceDeletion(ctx context.Context, kind KindOperations, kubeContext, namespace string) error {
	return poll(ctx, func() (bool, error) {
		output, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "get", "namespace", namespace, "--output", "name")
		if err == nil {
			return false, nil
		}
		message := strings.ToLower(string(output) + " " + err.Error())
		if strings.Contains(message, "not found") || strings.Contains(message, "notfound") {
			return true, nil
		}
		return false, err
	})
}

func podReady(t *testing.T, ctx context.Context, kind KindOperations, kubeContext, namespace string) bool {
	t.Helper()
	ready, err := podReadyRaw(ctx, kind, kubeContext, namespace)
	if err != nil {
		t.Fatal(err)
	}
	return ready
}

func podReadyRaw(ctx context.Context, kind KindOperations, kubeContext, namespace string) (bool, error) {
	output, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "get", "pods", "-o", "json")
	if err != nil {
		return false, err
	}
	var pods struct {
		Items []struct {
			Status struct {
				Conditions []struct {
					Type   string `json:"type"`
					Status string `json:"status"`
				} `json:"conditions"`
			} `json:"status"`
		} `json:"items"`
	}
	if err := json.Unmarshal(output, &pods); err != nil {
		return false, err
	}
	for _, pod := range pods.Items {
		for _, condition := range pod.Status.Conditions {
			if condition.Type == "Ready" && condition.Status == "True" {
				return true, nil
			}
		}
	}
	return false, nil
}

func endpointPort(t *testing.T, ctx context.Context, kind KindOperations, kubeContext, namespace string) int32 {
	t.Helper()
	port, err := endpointPortRaw(ctx, kind, kubeContext, namespace)
	if err != nil {
		t.Fatal(err)
	}
	return port
}

func endpointPortRaw(ctx context.Context, kind KindOperations, kubeContext, namespace string) (int32, error) {
	output, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "get", "endpointslices", "-l", "kubernetes.io/service-name=web", "-o", "json")
	if err != nil {
		return 0, err
	}
	var slices struct {
		Items []struct {
			Ports []struct {
				Port int32 `json:"port"`
			} `json:"ports"`
		} `json:"items"`
	}
	if err := json.Unmarshal(output, &slices); err != nil || len(slices.Items) == 0 || len(slices.Items[0].Ports) == 0 {
		return 0, fmt.Errorf("no Service EndpointSlice port: %s (decode err %v)", output, err)
	}
	return slices.Items[0].Ports[0].Port, nil
}

func endpointAddresses(t *testing.T, ctx context.Context, kind KindOperations, kubeContext, namespace string) []string {
	t.Helper()
	present, addresses, err := endpointAddressesRaw(ctx, kind, kubeContext, namespace)
	if err != nil {
		t.Fatal(err)
	}
	if !present {
		t.Fatal("Service EndpointSlice has not been created")
	}
	return addresses
}

func endpointAddressesRaw(ctx context.Context, kind KindOperations, kubeContext, namespace string) (bool, []string, error) {
	output, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "get", "endpointslices", "-l", "kubernetes.io/service-name=web", "-o", "json")
	if err != nil {
		return false, nil, err
	}
	var slices struct {
		Items []struct {
			Endpoints []struct {
				Addresses []string `json:"addresses"`
			} `json:"endpoints"`
		} `json:"items"`
	}
	if err := json.Unmarshal(output, &slices); err != nil {
		return false, nil, err
	}
	var addresses []string
	for _, slice := range slices.Items {
		for _, endpoint := range slice.Endpoints {
			addresses = append(addresses, endpoint.Addresses...)
		}
	}
	return len(slices.Items) > 0, addresses, nil
}

func waitForEndpointPort(ctx context.Context, kind KindOperations, kubeContext, namespace string, expected int32) error {
	return poll(ctx, func() (bool, error) {
		port, err := endpointPortRaw(ctx, kind, kubeContext, namespace)
		return port == expected, err
	})
}

func waitForEndpointAddressCount(ctx context.Context, kind KindOperations, kubeContext, namespace string, expected int) error {
	return poll(ctx, func() (bool, error) {
		present, addresses, err := endpointAddressesRaw(ctx, kind, kubeContext, namespace)
		return present && len(addresses) == expected, err
	})
}

func patchServicePort(t *testing.T, ctx context.Context, kind KindOperations, kubeContext, namespace string, port int) {
	t.Helper()
	patch := fmt.Sprintf(`{"spec":{"ports":[{"name":"http","port":80,"targetPort":%d}]}}`, port)
	if _, err := kind.runner.Run(ctx, "kubectl", "--context", kubeContext, "--namespace", namespace, "patch", "service", "web", "--type=merge", "--patch", patch); err != nil {
		t.Fatalf("patch Service targetPort: %v", err)
	}
}

func poll(ctx context.Context, check func() (bool, error)) error {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		ready, err := check()
		if err != nil {
			return err
		}
		if ready {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
		}
	}
}
