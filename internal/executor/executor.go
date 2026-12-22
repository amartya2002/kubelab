// Package executor defines the provider-independent execution boundary.
//
// An Executor runs one unit of agent work and reports what happens through an EventEmitter.
// It never touches the database, the HTTP layer or WebSockets: the orchestrator translates
// emitted events into persisted state and live events, so real CLI-backed providers can replace
// the mock without changes elsewhere.
package executor

import (
	"context"
	"os/exec"
	"strings"
)

// Participant is an employee taking part in the execution's conversation.
type Participant struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Role string `json:"role"`
}

// ExecutionRequest is everything an executor needs to do its work.
type ExecutionRequest struct {
	ExecutionID    string
	WorkspaceID    string
	ProjectID      string
	ProjectName    string
	Directory      string // project working directory (may be empty)
	ConversationID string
	SessionKey     string // durable Relay provider-session identity
	SessionID      string // provider-owned session identity to resume
	SessionMode    string // persistent or resume
	// SentContextHash is the hash of the instructions/context block this provider session already holds ("" for a new session).
	SentContextHash string
	Employee        Participant
	Participants    []Participant // everyone in the conversation, including Employee
	Provider        string
	Model           string
	Effort          string
	Prompt          string
	Scenario        string // optional hint; only the mock executor interprets it
	Attempt         int    // 1 for the first run, incremented by retries
	ContextText     string // compiled project context (see internal/ctxengine)
	// Purpose is "turn" (a normal reply) or "artifact" (draft a document; nothing is posted to the conversation).
	Purpose string
	// Instructions are the employee's standing instructions and responsibilities.
	Instructions string
	// ReadOnly forbids file changes (employee setting).
	ReadOnly bool
	// Attachments are artifacts the user attached as context. Their content is passed explicitly.
	Attachments []Attachment
	// AgentInstructions tells the model which Relay actions it may request (empty: none). See package agent.
	AgentInstructions string
	// WorkspaceSnapshot is the live roster (teams, subteams, employees, projects) the model
	// answers read questions from. It is empty when the roster could not be loaded.
	WorkspaceSnapshot string
	// Projectless is true for general and temporary conversations, which have no project.
	Projectless bool
}

// Attachment is an artifact passed to the executor as context.
type Attachment struct {
	Name    string
	Type    string
	Content string
}

// ExecutionResult is returned when an execution completes.
type ExecutionResult struct {
	Summary      string
	InputTokens  int
	OutputTokens int
	ExternalID   string // provider-owned session identity discovered during this run
	// CachedInputTokens is the part of InputTokens served from the provider's prompt cache (billed at a discount).
	CachedInputTokens int
	// ContextHash is set when this run sent the instructions/context block to the session.
	ContextHash string
}

// SessionObserver is implemented by an Env that wants the provider session ID as soon as it is known,
// so a failed or cancelled run still keeps its session and the next turn resumes instead of starting over.
type SessionObserver interface {
	SessionStarted(ctx context.Context, externalID string)
}

func notifySession(ctx context.Context, env Env, id string) {
	if o, ok := env.(SessionObserver); ok && id != "" {
		o.SessionStarted(ctx, id)
	}
}

// ExecutionError is a failure the executor wants recorded verbatim.
type ExecutionError struct {
	Reason    string
	Retryable bool
}

func (e *ExecutionError) Error() string { return e.Reason }

// providerFailure turns a provider-reported failure into an ExecutionError.
// A policy rejection can be a one-off false positive, so it stays retryable; the reason says so.
func providerFailure(msg string) *ExecutionError {
	l := strings.ToLower(msg)
	if strings.Contains(l, "invalid prompt") || strings.Contains(l, "usage policy") || strings.Contains(l, "flagged as potentially") {
		return &ExecutionError{Reason: "The provider's safety filter rejected this request: " + strings.TrimSpace(msg) +
			"\nThis is often a one-off false positive. Retry, or reword the message.", Retryable: true}
	}
	return &ExecutionError{Reason: msg, Retryable: true}
}

// Event is a progress report from an executor. The concrete kinds are below.
type Event interface{ event() }

// MessageStart opens a streamed assistant message identified by Key (unique within the execution).
type MessageStart struct{ Key string }

// MessageDelta appends text to the message Key.
type MessageDelta struct{ Key, Text string }

// MessageEnd finishes the message Key.
type MessageEnd struct{ Key string }

// ActivityStatus is the state of a tool/activity step.
type ActivityStatus string

// Activity step states.
const (
	ActivityRunning ActivityStatus = "running"
	ActivityDone    ActivityStatus = "done"
	ActivityFailed  ActivityStatus = "failed"
)

// Activity reports a tool call or work step. Re-emitting the same Key updates the earlier step.
type Activity struct {
	Key    string
	Tool   string
	Title  string
	Detail string
	Status ActivityStatus
}

// Progress reports overall completion (0-100).
type Progress struct {
	Percent int
	Label   string
}

func (MessageStart) event() {}
func (MessageDelta) event() {}
func (MessageEnd) event()   {}
func (Activity) event()     {}
func (Progress) event()     {}

// EventEmitter receives executor events. Emit returns an error when the execution must stop (for example, cancellation).
type EventEmitter interface {
	Emit(ctx context.Context, ev Event) error
}

// InputRequest asks the user to resolve a blocker.
type InputRequest struct {
	Question string
	Options  []string
}

// HandoffRequest delegates work to another employee.
type HandoffRequest struct {
	ToEmployeeID string
	Title        string
	Request      string
}

// Finding is a review finding.
type Finding struct {
	Title    string `json:"title"`
	Severity string `json:"severity"` // info|low|medium|high
	Detail   string `json:"detail"`
	Evidence string `json:"evidence,omitempty"`
}

// HandoffResult is what the delegate produced.
type HandoffResult struct {
	Summary  string
	Findings []Finding
}

// Decision is a project decision to publish into shared context.
type Decision struct {
	Title    string
	Body     string
	Evidence []string
}

// Host provides capabilities that need the orchestrator. Each call may block (blockers, handoffs).
type Host interface {
	// RequestInput pauses the execution until a user answers, and returns the answer.
	RequestInput(ctx context.Context, req InputRequest) (string, error)
	// Handoff delegates to another employee and waits for the result.
	Handoff(ctx context.Context, req HandoffRequest) (HandoffResult, error)
	// RecordFindings stores review findings as shared context.
	RecordFindings(ctx context.Context, findings []Finding) error
	// PublishDecision stores a project decision and notifies the other participants.
	PublishDecision(ctx context.Context, d Decision) error
}

// Env is the executor's view of the orchestrator.
type Env interface {
	EventEmitter
	Host
}

// Executor runs agent work for one provider.
type Executor interface {
	// Provider is the provider ID this executor serves ("mock", "claude-code", ...).
	Provider() string
	// Start runs the execution to completion. It returns when the work finishes or ctx is cancelled.
	Start(ctx context.Context, req ExecutionRequest, env Env) (ExecutionResult, error)
	// Cancel asks a provider-side process to stop. Context cancellation already interrupts Start;
	// this hook exists for providers that own an external process.
	Cancel(ctx context.Context, executionID string) error
}

type SessionCloser interface {
	CloseSession(context.Context, string) error
}

type SessionManager interface {
	SessionCloser
	CloseAll(context.Context) error
}

// CloseSessions stops provider session runtimes owned by Relay.
func CloseSessions(ctx context.Context, registry Registry) error {
	for _, e := range registry {
		if manager, ok := e.(SessionManager); ok {
			if err := manager.CloseAll(ctx); err != nil {
				return err
			}
		}
	}
	return nil
}

// Registry maps provider IDs to executors.
type Registry map[string]Executor

// NewRegistry registers the mock executor and the CLI-backed provider executors.
func NewRegistry(mock *MockExecutor, registries ...*ProcessRegistry) Registry {
	var registry *ProcessRegistry
	if len(registries) > 0 {
		registry = registries[0]
	}
	r := Registry{}
	persistent := NewCodexSessionManager(registry)
	for _, e := range []Executor{mock, NewClaudeCodeExecutorWithManager(registry, NewClaudeSessionManager(registry)), NewCodexExecutorWithManager(registry, persistent), NewOpenCodeExecutor(registry)} {
		r[e.Provider()] = e
	}
	return r
}

// Model describes a selectable model and its simulated price (USD per million tokens).
type Model struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	InputPerM   float64 `json:"inputPerMillion"`
	OutputPerM  float64 `json:"outputPerMillion"`
	Description string  `json:"description"`
	// Efforts lists the effort levels this model accepts. Empty means the provider's levels apply.
	Efforts []string `json:"efforts,omitempty"`
}

// Provider is a catalog entry.
type Provider struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Description string   `json:"description"`
	Binary      string   `json:"binary"`
	Implemented bool     `json:"implemented"`
	Simulated   bool     `json:"simulated"`
	Models      []Model  `json:"models"`
	Efforts     []string `json:"efforts"`
}

// Catalog lists every provider Relay knows about. Prices are illustrative and only used for simulated cost.
func staticCatalog() []Provider {
	efforts := []string{"low", "medium", "high"}
	return []Provider{
		{ID: "mock", Name: "Mock Provider", Description: "Scripted, simulated replies. No real AI model is called and nothing is billed.", Implemented: true, Simulated: true, Efforts: efforts,
			Models: []Model{{ID: "mock-1", Name: "Mock model", InputPerM: 3, OutputPerM: 15, Description: "Simulated model for safe testing"}}},
		{ID: "claude-code", Name: "Claude Code", Description: "Anthropic's Claude Code CLI, run headless in the project directory.", Binary: "claude", Implemented: true,
			Efforts: claudeEfforts,
			Models: []Model{{ID: "sonnet", Name: "Sonnet (latest alias)", InputPerM: 3, OutputPerM: 15}, {ID: "opus", Name: "Opus (latest alias)", InputPerM: 15, OutputPerM: 75}, {ID: "haiku", Name: "Haiku (latest alias)", InputPerM: 1, OutputPerM: 5},
				{ID: "claude-fable-5-2", Name: "Fable 5.2", InputPerM: 15, OutputPerM: 75}, {ID: "claude-opus-5-5", Name: "Opus 5.5", InputPerM: 15, OutputPerM: 75}, {ID: "claude-sonnet-5-5", Name: "Sonnet 5.5", InputPerM: 3, OutputPerM: 15}, {ID: "claude-haiku-5-5", Name: "Haiku 5.5", InputPerM: 1, OutputPerM: 5}}},
		{ID: "codex", Name: "Codex", Description: "OpenAI's Codex CLI, run headless in the project directory.", Binary: "codex", Implemented: true, Efforts: efforts,
			Models: []Model{{ID: "gpt-6-luna", Name: "GPT-6 Luna", InputPerM: 1.25, OutputPerM: 10, Description: "Pinned test model: cheap and fast, used by all live tests"}, {ID: "gpt-6-sol", Name: "GPT-6 Sol", InputPerM: 1.25, OutputPerM: 10}, {ID: "gpt-6-astra", Name: "GPT-6 Astra", InputPerM: 1.25, OutputPerM: 10}, {ID: "gpt-6.1-sol", Name: "GPT-6.1 Sol", InputPerM: 1.25, OutputPerM: 10}, {ID: "gpt-6.1-terra", Name: "GPT-6.1 Terra", InputPerM: 1.25, OutputPerM: 10}, {ID: "gpt-5-codex", Name: "GPT-5 Codex", InputPerM: 1.25, OutputPerM: 10}, {ID: "gpt-5", Name: "GPT-5", InputPerM: 1.25, OutputPerM: 10}}},
		{ID: "opencode", Name: "OpenCode", Description: "The OpenCode CLI, run headless in the project directory.", Binary: "opencode", Implemented: true, Efforts: efforts,
			Models: []Model{{ID: "default", Name: "Configured default", InputPerM: 2, OutputPerM: 10}}},
	}
}

// FindProvider returns the catalog entry for id.
func FindProvider(id string) (Provider, bool) {
	for _, p := range Catalog() {
		if p.ID == id {
			return p, true
		}
	}
	return Provider{}, false
}

// Installed reports whether the provider's CLI binary is on PATH (mock needs none).
func (p Provider) Installed() bool {
	if p.Binary == "" {
		return true
	}
	_, err := exec.LookPath(p.Binary)
	return err == nil
}

// cachedInputDiscount is the share of the normal input price charged for prompt-cache reads.
const cachedInputDiscount = 0.1

// CostMicros computes simulated cost in micro-dollars for a model. cached is the part of in read from the prompt cache.
func CostMicros(provider, model string, in, cached, out int) int64 {
	if cached < 0 {
		cached = 0
	}
	if cached > in {
		cached = in
	}
	p, ok := FindProvider(provider)
	if !ok {
		return 0
	}
	for _, m := range p.Models {
		if m.ID == model {
			return int64(float64(in-cached)*m.InputPerM + float64(cached)*m.InputPerM*cachedInputDiscount + float64(out)*m.OutputPerM)
		}
	}
	return 0
}

var claudeEfforts = []string{"low", "medium", "high", "xhigh", "max"}
