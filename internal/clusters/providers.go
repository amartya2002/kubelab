// Package clusters defines the safe, extensible cluster-provider boundary.
package clusters

import "context"

// Capability is a provider feature exposed to question requirements and the UI.
type Capability string

const (
	CapabilityProvision  Capability = "provision"
	CapabilityDelete     Capability = "delete"
	CapabilityKubeconfig Capability = "kubeconfig"
)

// Prerequisite records a host tool and, separately, whether its current service responds.
type Prerequisite struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Installed bool   `json:"installed"`
	// Ready means the version/service probe succeeded and provider-specific compatibility checks passed.
	Ready        bool   `json:"ready"`
	Version      string `json:"version,omitempty"`
	Instructions string `json:"instructions,omitempty"`
}

// Availability is deliberately read-only: it never provisions, changes a context, or touches a cluster.
type Availability struct {
	ID            string         `json:"id"`
	Name          string         `json:"name"`
	Available     bool           `json:"available"`
	Capabilities  []Capability   `json:"capabilities"`
	Prerequisites []Prerequisite `json:"prerequisites"`
}

// Provider reports discovery information for one Kubernetes distribution. Kind mutation
// operations currently live on KindOperations; a shared lifecycle interface remains future work.
type Provider interface {
	ID() string
	Name() string
	Detect(context.Context) Availability
}

// Registry makes providers discoverable without provider-specific branches in API handlers.
type Registry struct{ providers []Provider }

func NewRegistry(providers ...Provider) *Registry { return &Registry{providers: providers} }

func (r *Registry) DetectAll(ctx context.Context) []Availability {
	out := make([]Availability, 0, len(r.providers))
	for _, provider := range r.providers {
		out = append(out, provider.Detect(ctx))
	}
	return out
}
