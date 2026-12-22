package executor

import (
	"context"
	"fmt"
	"os/exec"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
)

// Process describes a provider process started by Relay.
type Process struct {
	ID             string    `json:"id"`
	PID            int       `json:"pid"`
	Provider       string    `json:"provider"`
	Binary         string    `json:"binary"`
	Command        string    `json:"command"`
	Directory      string    `json:"directory"`
	Port           string    `json:"port"`
	ConversationID string    `json:"conversationId"`
	Employee       string    `json:"employee"`
	StartedAt      time.Time `json:"startedAt"`
}

// ProcessRegistry owns the provider children created by the current Relay process.
type ProcessRegistry struct {
	mu    sync.Mutex
	items map[string]*managedProcess
}

type managedProcess struct {
	Process
	cmd *exec.Cmd
}

func NewProcessRegistry() *ProcessRegistry {
	return &ProcessRegistry{items: map[string]*managedProcess{}}
}

func (r *ProcessRegistry) track(id string, cmd *exec.Cmd, req ExecutionRequest, bin string, args []string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.items[id] = &managedProcess{Process: Process{ID: id, PID: cmd.Process.Pid, Provider: req.Provider, Binary: bin, Command: strings.Join(append([]string{bin}, args...), " "), Directory: req.Directory, ConversationID: req.ConversationID, Employee: req.Employee.Name, StartedAt: time.Now().UTC()}, cmd: cmd}
}

func (r *ProcessRegistry) untrack(id string) { r.mu.Lock(); delete(r.items, id); r.mu.Unlock() }

func (r *ProcessRegistry) List() []Process {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := make([]Process, 0, len(r.items))
	for _, p := range r.items {
		out = append(out, p.Process)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].StartedAt.Before(out[j].StartedAt) })
	return out
}

// Terminate kills only a process registered by Relay. Context cancellation handles normal cleanup.
func (r *ProcessRegistry) Terminate(ctx context.Context, id string) error {
	r.mu.Lock()
	p := r.items[id]
	r.mu.Unlock()
	if p == nil {
		return fmt.Errorf("managed process %q not found", id)
	}
	if err := p.cmd.Process.Kill(); err != nil && runtime.GOOS == "windows" {
		return err
	}
	r.untrack(id)
	return nil
}
