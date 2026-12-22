package clusters

import (
	"context"
	"os/exec"
	"strings"
	"time"
)

// KindProvider detects the prerequisites for disposable local Kind clusters.
type KindProvider struct{}

func (KindProvider) ID() string   { return "kind" }
func (KindProvider) Name() string { return "Kind" }

func (KindProvider) Detect(ctx context.Context) Availability {
	kind := tool(ctx, "kind", []string{"version"}, "Install Kind: https://kind.sigs.k8s.io/docs/user/quick-start/")
	docker := tool(ctx, "docker", []string{"version", "--format", "{{.Server.Version}}"}, "Install and start Docker, or use Podman with its Docker-compatible API.")
	podman := tool(ctx, "podman", []string{"version", "--format", "{{.Server.Version}}"}, "Install Podman and enable its Docker-compatible API socket.")
	dockerReady := docker.Ready
	podmanReady := podman.Ready
	if docker.Installed && !dockerReady {
		docker.Instructions = "Docker is installed but its daemon did not respond. Start Docker and retry."
	}
	if podman.Installed && !podmanReady {
		podman.Instructions = "Podman is installed but its service did not respond. Start the Podman API service and retry."
	}
	if podmanReady && !kindPodmanCompatible(ctx) {
		podman.Instructions = "This Podman version is incompatible with Kind's Docker-label query. Install Docker or use a compatible Podman/Kind combination."
		podman.Ready = false
	}
	runtime := dockerReady || podman.Ready
	kindReady := kind.Ready
	return Availability{
		ID: "kind", Name: "Kind", Available: kindReady && runtime,
		Capabilities:  []Capability{CapabilityProvision, CapabilityDelete, CapabilityKubeconfig},
		Prerequisites: []Prerequisite{kind, docker, podman},
	}
}

func kindPodmanCompatible(parent context.Context) bool {
	ctx, cancel := context.WithTimeout(parent, 2*time.Second)
	defer cancel()
	return exec.CommandContext(ctx, "podman", "ps", "-a", "--filter", "label=io.x-k8s.kind.cluster", "--format", "{{index .Labels \"io.x-k8s.kind.cluster\"}}").Run() == nil
}

func tool(parent context.Context, binary string, args []string, instructions string) Prerequisite {
	p := Prerequisite{ID: binary, Name: binary, Instructions: instructions}
	path, err := exec.LookPath(binary)
	if err != nil {
		return p
	}
	p.Installed = true
	ctx, cancel := context.WithTimeout(parent, 2*time.Second)
	defer cancel()
	output, err := exec.CommandContext(ctx, path, args...).Output()
	if err != nil {
		return p
	}
	p.Version = strings.TrimSpace(string(output))
	p.Ready = p.Version != ""
	return p
}
