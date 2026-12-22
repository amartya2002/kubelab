package clusters

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"time"
)

var clusterNamePattern = regexp.MustCompile(`^[a-z0-9][a-z0-9.-]{0,62}$`)

type Runtime string

const (
	RuntimeDocker Runtime = "docker"
	RuntimePodman Runtime = "podman"
)

type CreateConfig struct {
	Name    string        `json:"name"`
	Runtime Runtime       `json:"runtime"`
	Wait    time.Duration `json:"-"`
}

type Cluster struct {
	Name       string `json:"name"`
	Context    string `json:"context"`
	Kubeconfig []byte `json:"-"`
}

type CommandRunner interface {
	Run(context.Context, string, ...string) ([]byte, error)
	RunInput(context.Context, string, []byte, ...string) ([]byte, error)
}

type shellRunner struct{}

func (shellRunner) Run(ctx context.Context, binary string, args ...string) ([]byte, error) {
	path, err := exec.LookPath(binary)
	if err != nil {
		return nil, fmt.Errorf("%s is not installed: %w", binary, err)
	}
	return exec.CommandContext(ctx, path, args...).CombinedOutput()
}

func (shellRunner) RunInput(ctx context.Context, binary string, input []byte, args ...string) ([]byte, error) {
	path, err := exec.LookPath(binary)
	if err != nil {
		return nil, fmt.Errorf("%s is not installed: %w", binary, err)
	}
	cmd := exec.CommandContext(ctx, path, args...)
	cmd.Stdin = strings.NewReader(string(input))
	return cmd.CombinedOutput()
}

// KindOperations performs only explicitly named, single-cluster operations. It never lists or
// changes the user's default kubeconfig context.
type KindOperations struct{ runner CommandRunner }

func NewKindOperations() KindOperations { return KindOperations{runner: shellRunner{}} }

// NewKindOperationsWithRunner allows callers and tests to supply a command runner.
func NewKindOperationsWithRunner(runner CommandRunner) KindOperations {
	if runner == nil {
		runner = shellRunner{}
	}
	return KindOperations{runner: runner}
}

func (k KindOperations) Create(ctx context.Context, cfg CreateConfig) (Cluster, error) {
	if err := validateCreateConfig(cfg); err != nil {
		return Cluster{}, err
	}
	wait := cfg.Wait
	if wait <= 0 {
		wait = 5 * time.Minute
	}
	waitCtx, cancel := context.WithTimeout(ctx, wait)
	defer cancel()
	args := []string{"create", "cluster", "--name", cfg.Name, "--wait", wait.String()}
	env := cfg.Runtime
	if env == "" {
		env = RuntimePodman
	}
	// Kind's provider selection is explicit and process-scoped.
	if env == RuntimePodman {
		output, err := k.runWithEnv(waitCtx, "KIND_EXPERIMENTAL_PROVIDER=podman", "kind", args...)
		if err != nil {
			return Cluster{}, commandError("create Kind cluster", output, err)
		}
	} else {
		output, err := k.runner.Run(waitCtx, "kind", args...)
		if err != nil {
			return Cluster{}, commandError("create Kind cluster", output, err)
		}
	}
	return k.inspect(waitCtx, cfg.Name, env)
}

func (k KindOperations) Delete(ctx context.Context, name string, runtime Runtime) error {
	if err := validateName(name); err != nil {
		return err
	}
	var listed []byte
	var listErr error
	if runtime == RuntimePodman {
		listed, listErr = k.runWithEnv(ctx, "KIND_EXPERIMENTAL_PROVIDER=podman", "kind", "get", "clusters")
	} else {
		listed, listErr = k.runner.Run(ctx, "kind", "get", "clusters")
	}
	if listErr != nil {
		return commandError("list Kind clusters before deletion", listed, listErr)
	}
	found := false
	for _, existing := range strings.Fields(string(listed)) {
		if existing == name {
			found = true
			break
		}
	}
	if !found {
		return nil // deletion is idempotent when the explicitly selected cluster is already gone
	}
	args := []string{"delete", "cluster", "--name", name}
	var output []byte
	var err error
	if runtime == RuntimePodman {
		output, err = k.runWithEnv(ctx, "KIND_EXPERIMENTAL_PROVIDER=podman", "kind", args...)
	} else {
		output, err = k.runner.Run(ctx, "kind", args...)
	}
	if err != nil {
		return commandError("delete Kind cluster", output, err)
	}
	return nil
}

func (k KindOperations) Health(ctx context.Context, name string) (bool, error) {
	if err := validateName(name); err != nil {
		return false, err
	}
	output, err := k.runner.Run(ctx, "kubectl", "--context", "kind-"+name, "get", "nodes", "--no-headers")
	if err != nil {
		return false, commandError("check cluster health", output, err)
	}
	for _, line := range strings.Split(strings.TrimSpace(string(output)), "\n") {
		fields := strings.Fields(line)
		if len(fields) >= 2 && fields[1] == "Ready" {
			return true, nil
		}
	}
	return false, nil
}

func (k KindOperations) inspect(ctx context.Context, name string, runtime Runtime) (Cluster, error) {
	healthy, err := k.Health(ctx, name)
	if err != nil {
		return Cluster{}, err
	}
	if !healthy {
		return Cluster{}, fmt.Errorf("cluster %q was created but has no Ready node", name)
	}
	var kubeconfig []byte
	if runtime == RuntimePodman {
		kubeconfig, err = k.runWithEnv(ctx, "KIND_EXPERIMENTAL_PROVIDER=podman", "kind", "get", "kubeconfig", "--name", name)
	} else {
		kubeconfig, err = k.runner.Run(ctx, "kind", "get", "kubeconfig", "--name", name)
	}
	if err != nil {
		return Cluster{}, commandError("retrieve cluster kubeconfig", kubeconfig, err)
	}
	return Cluster{Name: name, Context: "kind-" + name, Kubeconfig: kubeconfig}, nil
}

func (k KindOperations) runWithEnv(ctx context.Context, value, binary string, args ...string) ([]byte, error) {
	path, err := exec.LookPath(binary)
	if err != nil {
		return nil, fmt.Errorf("%s is not installed: %w", binary, err)
	}
	cmd := exec.CommandContext(ctx, path, args...)
	cmd.Env = append(os.Environ(), value)
	return cmd.CombinedOutput()
}

func validateCreateConfig(cfg CreateConfig) error {
	if err := validateName(cfg.Name); err != nil {
		return err
	}
	if cfg.Runtime != "" && cfg.Runtime != RuntimeDocker && cfg.Runtime != RuntimePodman {
		return fmt.Errorf("unsupported Kind runtime %q", cfg.Runtime)
	}
	return nil
}
func validateName(name string) error {
	if !clusterNamePattern.MatchString(name) {
		return fmt.Errorf("invalid cluster name %q", name)
	}
	return nil
}
func commandError(action string, output []byte, err error) error {
	return fmt.Errorf("%s: %w: %s", action, err, strings.TrimSpace(string(output)))
}
