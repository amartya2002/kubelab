package executor

import (
	"context"
	"fmt"
	"hash/fnv"
	"regexp"
	"strings"
	"time"
)

// Mock scenario IDs. The orchestrator's demo controls and prompt keywords select among them.
const (
	ScenarioSingle     = "single"     // A: one employee builds something
	ScenarioHandoff    = "handoff"    // B: employee hands a review to a reviewer
	ScenarioConcurrent = "concurrent" // C: several employees work in parallel
	ScenarioBlocked    = "blocked"    // D: employee blocks and waits for the user
	ScenarioFailure    = "failure"    // E: execution fails; the retry succeeds
	ScenarioContext    = "context"    // F: employee publishes a project decision
	ScenarioReview     = "review"     // delegate side of a handoff
)

// MockExecutor runs deterministic, scripted scenarios. Output depends only on the request, never on randomness.
type MockExecutor struct {
	// Pace scales every delay (1 = demo speed, 0.01 = effectively instant for tests).
	Pace float64
	// PaceFn, when set, supplies the pace for each execution (the user-selected simulated speed).
	PaceFn func() float64
}

// NewMockExecutor returns a mock at demo speed.
func NewMockExecutor() *MockExecutor { return &MockExecutor{Pace: 1} }

// Provider implements Executor.
func (m *MockExecutor) Provider() string { return "mock" }

// Cancel implements Executor; context cancellation already stops Start.
func (m *MockExecutor) Cancel(context.Context, string) error { return nil }

var mentionRe = regexp.MustCompile(`@\w+`)

// InferScenario picks a scenario from the prompt when none was requested explicitly.
func InferScenario(prompt string) string {
	p := strings.ToLower(prompt)
	has := func(words ...string) bool {
		for _, w := range words {
			if strings.Contains(p, w) {
				return true
			}
		}
		return false
	}
	switch {
	case has("handoff", "hand off", "ask leo", "have leo", "get a review", "for review", "review my"):
		return ScenarioHandoff
	case has("blocker", "blocked", "need clarification", "ask me"):
		return ScenarioBlocked
	case has("simulate failure", "fail", "crash"):
		return ScenarioFailure
	case has("decision", "decide", "publish context"):
		return ScenarioContext
	case has("in parallel", "concurrent", "at the same time"):
		return ScenarioConcurrent
	}
	return ScenarioSingle
}

type run struct {
	m      *MockExecutor
	req    ExecutionRequest
	env    Env
	pace   float64
	out    strings.Builder
	flavor string
	topic  string
	seq    int
}

// Start implements Executor.
func (m *MockExecutor) Start(ctx context.Context, req ExecutionRequest, env Env) (ExecutionResult, error) {
	if IsCompact(req.Prompt) {
		if err := env.Emit(ctx, MessageStart{Key: "mock-compact"}); err != nil {
			return ExecutionResult{}, err
		}
		_ = env.Emit(ctx, MessageDelta{Key: "mock-compact", Text: "Context compacted."})
		_ = env.Emit(ctx, MessageEnd{Key: "mock-compact"})
		return ExecutionResult{Summary: "Context compacted.", InputTokens: 10, OutputTokens: 10}, nil
	}
	pace := m.Pace
	if m.PaceFn != nil {
		pace = m.PaceFn()
	}
	if pace <= 0 {
		pace = 1
	}
	switch req.Effort { // higher effort "thinks" a little longer
	case "low":
		pace *= 0.7
	case "high", "xhigh", "max", "ultra":
		pace *= 1.3
	}
	r := &run{m: m, req: req, env: env, pace: pace, flavor: flavorOf(req.Employee.Role), topic: topicOf(req.Prompt)}
	if req.Purpose != "artifact" {
		if answer, ok := rosterAnswer(req); ok {
			if err := r.say(ctx, answer); err != nil {
				return ExecutionResult{}, err
			}
			if err := r.progress(ctx, 100, "Done"); err != nil {
				return ExecutionResult{}, err
			}
			in := 1200 + len(req.Prompt)/3 + len(req.ContextText)/4 + int(hash(req.Prompt)%400)
			return ExecutionResult{Summary: fmt.Sprintf("%s answered a workspace question", req.Employee.Name), InputTokens: in, OutputTokens: r.out.Len()/4 + 60}, nil
		}
	}
	scenario := req.Scenario
	if scenario == "" {
		scenario = InferScenario(req.Prompt)
	}
	var summary string
	var err error
	if req.Purpose == "artifact" {
		scenario = "artifact"
	}
	switch scenario {
	case "artifact":
		summary, err = r.draftArtifact(ctx)
	case ScenarioReview:
		summary, err = r.review(ctx)
	case ScenarioHandoff:
		if r.flavor == "review" {
			summary, err = r.review(ctx)
		} else {
			summary, err = r.handoff(ctx)
		}
	case ScenarioBlocked:
		summary, err = r.blocked(ctx)
	case ScenarioFailure:
		summary, err = r.failure(ctx)
	case ScenarioContext:
		summary, err = r.decision(ctx)
	case ScenarioConcurrent:
		summary, err = r.work(ctx, true, "")
	default:
		summary, err = r.work(ctx, false, "")
	}
	if err != nil {
		return ExecutionResult{}, err
	}
	in := 1200 + len(req.Prompt)/3 + len(req.ContextText)/4 + int(hash(req.Prompt)%400)
	return ExecutionResult{Summary: summary, InputTokens: in, OutputTokens: r.out.Len()/4 + 60}, nil
}

func hash(s string) uint32 {
	h := fnv.New32a()
	_, _ = h.Write([]byte(s))
	return h.Sum32()
}

func flavorOf(role string) string {
	r := strings.ToLower(role)
	switch {
	case strings.Contains(r, "review"):
		return "review"
	case strings.Contains(r, "design"), strings.Contains(r, "ux"), strings.Contains(r, "ui"), strings.Contains(r, "front"):
		return "design"
	case strings.Contains(r, "growth"), strings.Contains(r, "market"):
		return "growth"
	case strings.Contains(r, "back"), strings.Contains(r, "engineer"), strings.Contains(r, "develop"), strings.Contains(r, "platform"):
		return "backend"
	}
	return "general"
}

// rosterQuestion reports prompts that ask about the workspace roster instead of
// requesting work. These are answered from the snapshot the orchestrator attaches,
// so the employee never claims it cannot see teams or employees.
func rosterQuestion(prompt string) bool {
	p := strings.ToLower(prompt)
	has := func(words ...string) bool {
		for _, w := range words {
			if strings.Contains(p, w) {
				return true
			}
		}
		return false
	}
	asks := has("how many", "how much", "count", "number of", "what", "which", "list", "show", "who", "tell me")
	about := has("team", "subteam", "sub-team", "employee", "people", "staff", "member", "project")
	return asks && about
}

// rosterAnswer answers a roster question from the attached snapshot.
func rosterAnswer(req ExecutionRequest) (string, bool) {
	if strings.TrimSpace(req.WorkspaceSnapshot) == "" || !rosterQuestion(req.Prompt) {
		return "", false
	}
	return "Here is the current workspace roster:\n\n" + strings.TrimSpace(req.WorkspaceSnapshot), true
}

var verbRe = regexp.MustCompile(`(?i)\b(?:build|implement|create|add|design|write|review|fix|draft|plan|make)\s+(.+)`)

func topicOf(prompt string) string {
	p := strings.TrimSpace(mentionRe.ReplaceAllString(prompt, ""))
	p = strings.TrimSpace(strings.Trim(p, ".!?,: "))
	if m := verbRe.FindStringSubmatch(p); m != nil {
		p = m[1]
	}
	words := strings.Fields(p)
	if len(words) > 7 {
		words = words[:7]
	}
	if len(words) == 0 {
		return "the requested work"
	}
	return strings.TrimRight(strings.Join(words, " "), ".,;:")
}

func (r *run) sleep(ctx context.Context, d time.Duration) error {
	d = time.Duration(float64(d) * r.pace)
	if d <= 0 {
		return ctx.Err()
	}
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

func (r *run) key(prefix string) string {
	r.seq++
	return fmt.Sprintf("%s-%d", prefix, r.seq)
}

// say streams text as a message, a few words at a time.
func (r *run) say(ctx context.Context, text string) error {
	key := r.key("msg")
	if err := r.env.Emit(ctx, MessageStart{Key: key}); err != nil {
		return err
	}
	words := strings.SplitAfter(text, " ")
	for i := 0; i < len(words); i += 3 {
		end := i + 3
		if end > len(words) {
			end = len(words)
		}
		if err := r.env.Emit(ctx, MessageDelta{Key: key, Text: strings.Join(words[i:end], "")}); err != nil {
			return err
		}
		if err := r.sleep(ctx, 28*time.Millisecond); err != nil {
			return err
		}
	}
	r.out.WriteString(text)
	return r.env.Emit(ctx, MessageEnd{Key: key})
}

// step reports a tool call that runs for d, ending in the given status.
func (r *run) step(ctx context.Context, tool, title, detail string, d time.Duration, end ActivityStatus) error {
	key := r.key("act")
	if err := r.env.Emit(ctx, Activity{Key: key, Tool: tool, Title: title, Detail: detail, Status: ActivityRunning}); err != nil {
		return err
	}
	if err := r.sleep(ctx, d); err != nil {
		return err
	}
	return r.env.Emit(ctx, Activity{Key: key, Tool: tool, Title: title, Detail: detail, Status: end})
}

func (r *run) progress(ctx context.Context, p int, label string) error {
	return r.env.Emit(ctx, Progress{Percent: p, Label: label})
}

func (r *run) readContext(ctx context.Context) error {
	detail := "project " + r.req.ProjectName
	if r.req.ContextText != "" {
		detail += " · " + fmt.Sprintf("%d chars of shared context", len(r.req.ContextText))
	}
	return r.step(ctx, "context.read", "Reading project context", detail, 500*time.Millisecond, ActivityDone)
}

// intro text for the employee's first message.
func (r *run) intro() string {
	name := r.req.Employee.Name
	switch r.flavor {
	case "design":
		return fmt.Sprintf("On it — I'll design **%s**. I'm starting with the layout and the empty, loading and error states, then I'll hand the tokens to engineering.\n\n1. Audit existing screens for patterns to reuse\n2. Sketch the layout and responsive behaviour\n3. Specify states and spacing", r.topic)
	case "growth":
		return fmt.Sprintf("Got it — I'll work on **%s**. First pass: define the audience and the one metric that matters, then outline experiments.\n\n1. Segment the audience\n2. Pick the success metric\n3. Draft two experiments", r.topic)
	case "review":
		return fmt.Sprintf("I'll review **%s**: correctness first, then maintainability and tests.", r.topic)
	case "backend":
		return fmt.Sprintf("On it — I'll build **%s**. Plan:\n\n1. Define the domain types and storage\n2. Implement the service layer\n3. Cover the edge cases with tests", r.topic)
	}
	return fmt.Sprintf("%s here — I'll take **%s** and report back as I go.", name, r.topic)
}

func (r *run) outro() string {
	switch r.flavor {
	case "design":
		return fmt.Sprintf("## Design summary\n\n**%s** is specced.\n\n| State | Treatment |\n| --- | --- |\n| Empty | Illustration + primary action |\n| Loading | Skeleton rows, no spinner |\n| Error | Inline banner with retry |\n\n```tsx\n<Card className=\"p-4 sm:p-6\">\n  <PageHeader title=\"%s\" />\n  <EmptyState action={<Button>Create</Button>} />\n</Card>\n```\n\nTokens and spacing are in the design notes; ready for engineering.", r.topic, titleCase(r.topic))
	case "growth":
		return fmt.Sprintf("## Plan for %s\n\n- **Audience:** teams shipping weekly\n- **Metric:** activation within 7 days\n- **Experiments:** (1) guided setup, (2) lifecycle email\n\nI'll track results in Operations.", r.topic)
	case "backend":
		return fmt.Sprintf("## Implementation summary\n\n**%s** is in place.\n\n| File | Change |\n| --- | --- |\n| `internal/auth/service.go` | New service with session handling |\n| `internal/auth/service_test.go` | 9 table-driven tests |\n| `db/migrations/0005_auth.sql` | Schema for the new tables |\n\n```go\nfunc (s *Service) Login(ctx context.Context, email, password string) (Session, error) {\n\tuser, err := s.users.ByEmail(ctx, email)\n\tif err != nil || !verify(password, user.Hash) {\n\t\treturn Session{}, ErrInvalidCredentials\n\t}\n\treturn s.sessions.Create(ctx, user.ID)\n}\n```\n\nAll tests pass (`ok internal/auth 0.42s`).", r.topic)
	}
	return fmt.Sprintf("Done with **%s**. Summary: scoped the work, completed it, and recorded the result in the project activity.", r.topic)
}

func titleCase(s string) string {
	parts := strings.Fields(s)
	for i, p := range parts {
		parts[i] = strings.ToUpper(p[:1]) + p[1:]
	}
	return strings.Join(parts, " ")
}

func (r *run) summary() string {
	return fmt.Sprintf("%s completed %s", r.req.Employee.Name, r.topic)
}

func (r *run) workSteps(ctx context.Context, long bool) error {
	steps := map[string][][3]string{
		"backend": {{"file.write", "Writing internal/auth/service.go", "+142 lines"}, {"file.write", "Writing internal/auth/service_test.go", "+96 lines"}, {"shell", "go test ./internal/auth/...", "ok  internal/auth  0.42s"}},
		"design":  {{"design.sketch", "Drafting layout", "3 breakpoints"}, {"design.tokens", "Defining spacing and colour tokens", "12 tokens"}, {"design.review", "Checking contrast and focus states", "WCAG AA pass"}},
		"growth":  {{"analytics.query", "Pulling activation funnel", "4 stages"}, {"doc.write", "Drafting experiment brief", "2 experiments"}},
		"general": {{"shell", "Gathering context", "3 sources"}, {"doc.write", "Drafting result", "1 document"}},
	}
	list := steps[r.flavor]
	if list == nil {
		list = steps["general"]
	}
	for i, s := range list {
		if err := r.step(ctx, s[0], s[1], s[2], 650*time.Millisecond, ActivityDone); err != nil {
			return err
		}
		p := 30 + (60*(i+1))/len(list)
		if err := r.progress(ctx, p, s[1]); err != nil {
			return err
		}
		if long {
			if err := r.sleep(ctx, 700*time.Millisecond); err != nil {
				return err
			}
		}
	}
	return nil
}

// work is Scenario A (and C, which just runs longer so timelines overlap).
func (r *run) work(ctx context.Context, long bool, note string) (string, error) {
	if err := r.progress(ctx, 5, "Starting"); err != nil {
		return "", err
	}
	if err := r.readContext(ctx); err != nil {
		return "", err
	}
	intro := r.intro()
	if note != "" {
		intro = note + "\n\n" + intro
	}
	if err := r.say(ctx, intro); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 25, "Planned"); err != nil {
		return "", err
	}
	if err := r.workSteps(ctx, long); err != nil {
		return "", err
	}
	if err := r.say(ctx, r.outro()); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 100, "Done"); err != nil {
		return "", err
	}
	return r.summary(), nil
}

// Scenario B, requesting side.
func (r *run) handoff(ctx context.Context) (string, error) {
	var reviewer *Participant
	for i := range r.req.Participants {
		p := r.req.Participants[i]
		if p.ID != r.req.Employee.ID && flavorOf(p.Role) == "review" {
			reviewer = &p
			break
		}
	}
	if reviewer == nil {
		return "", &ExecutionError{Reason: "No reviewer is part of this conversation. Add a reviewer (for example Leo) and retry the handoff."}
	}
	if err := r.progress(ctx, 5, "Starting"); err != nil {
		return "", err
	}
	if err := r.readContext(ctx); err != nil {
		return "", err
	}
	if err := r.say(ctx, fmt.Sprintf("I've finished the first pass on **%s**. Before this goes further I want **%s** to review it.", r.topic, reviewer.Name)); err != nil {
		return "", err
	}
	if err := r.workSteps(ctx, false); err != nil {
		return "", err
	}
	key := r.key("act")
	title := fmt.Sprintf("Waiting for %s's review", reviewer.Name)
	if err := r.env.Emit(ctx, Activity{Key: key, Tool: "handoff", Title: title, Detail: "handoff requested", Status: ActivityRunning}); err != nil {
		return "", err
	}
	res, err := r.env.Handoff(ctx, HandoffRequest{ToEmployeeID: reviewer.ID, Title: "Review: " + r.topic,
		Request: fmt.Sprintf("Please review %s. Focus on correctness, error handling and test coverage.", r.topic)})
	if err != nil {
		_ = r.env.Emit(ctx, Activity{Key: key, Tool: "handoff", Title: title, Detail: err.Error(), Status: ActivityFailed})
		return "", err
	}
	if err := r.env.Emit(ctx, Activity{Key: key, Tool: "handoff", Title: title, Detail: fmt.Sprintf("%d findings received", len(res.Findings)), Status: ActivityDone}); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 80, "Review received"); err != nil {
		return "", err
	}
	var b strings.Builder
	fmt.Fprintf(&b, "%s finished the review with **%d findings**:\n\n", reviewer.Name, len(res.Findings))
	for _, f := range res.Findings {
		fmt.Fprintf(&b, "- **%s** (%s): %s\n", f.Title, f.Severity, f.Detail)
	}
	b.WriteString("\nI'll address these now.")
	if err := r.say(ctx, b.String()); err != nil {
		return "", err
	}
	if err := r.step(ctx, "file.write", "Applying review fixes", fmt.Sprintf("%d changes", len(res.Findings)), 600*time.Millisecond, ActivityDone); err != nil {
		return "", err
	}
	if err := r.say(ctx, "All findings addressed. Ready to merge."); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 100, "Done"); err != nil {
		return "", err
	}
	return fmt.Sprintf("%s completed %s after review by %s", r.req.Employee.Name, r.topic, reviewer.Name), nil
}

// Scenario B, delegate side. Also used when a reviewer is asked directly.
func (r *run) review(ctx context.Context) (string, error) {
	if err := r.progress(ctx, 10, "Reading the change"); err != nil {
		return "", err
	}
	if err := r.step(ctx, "git.diff", "Reading diff", "7 files changed", 600*time.Millisecond, ActivityDone); err != nil {
		return "", err
	}
	if err := r.say(ctx, fmt.Sprintf("Reviewing **%s**. Looking at error handling, concurrency and tests.", r.topic)); err != nil {
		return "", err
	}
	if err := r.step(ctx, "shell", "Running staticcheck ./...", "0 issues, 2 suggestions", 700*time.Millisecond, ActivityDone); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 60, "Analysing"); err != nil {
		return "", err
	}
	findings := []Finding{
		{Title: "Missing context cancellation", Severity: "medium", Detail: "The background loop ignores ctx.Done(), so shutdown can hang.", Evidence: "internal/worker/loop.go:48"},
		{Title: "Unbounded retry", Severity: "low", Detail: "Retries have no upper bound; cap at 5 with backoff.", Evidence: "internal/worker/retry.go:21"},
		{Title: "Test gap", Severity: "low", Detail: "No test covers the expired-token path.", Evidence: "internal/auth/service_test.go"},
	}
	var b strings.Builder
	b.WriteString("## Review findings\n\n")
	for i, f := range findings {
		fmt.Fprintf(&b, "%d. **%s** — _%s_. %s\n", i+1, f.Title, f.Severity, f.Detail)
	}
	b.WriteString("\nOverall the change is solid; fix the medium item before merging.")
	if err := r.say(ctx, b.String()); err != nil {
		return "", err
	}
	if err := r.env.RecordFindings(ctx, findings); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 100, "Review complete"); err != nil {
		return "", err
	}
	return fmt.Sprintf("Reviewed %s: 3 findings (1 medium, 2 low)", r.topic), nil
}

// Scenario D.
func (r *run) blocked(ctx context.Context) (string, error) {
	if err := r.progress(ctx, 5, "Starting"); err != nil {
		return "", err
	}
	if err := r.readContext(ctx); err != nil {
		return "", err
	}
	if err := r.say(ctx, r.intro()); err != nil {
		return "", err
	}
	if err := r.step(ctx, "file.read", "Checking existing configuration", "config/auth.yaml", 600*time.Millisecond, ActivityDone); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 35, "Blocked on a decision"); err != nil {
		return "", err
	}
	if err := r.say(ctx, "I'm blocked: the requirements don't say how long a session should stay valid. I need an answer before I can continue."); err != nil {
		return "", err
	}
	answer, err := r.env.RequestInput(ctx, InputRequest{Question: "How long should a login session stay valid?", Options: []string{"1 day", "14 days", "30 days"}})
	if err != nil {
		return "", err
	}
	if err := r.say(ctx, fmt.Sprintf("Thanks — using **%s** for session lifetime. Continuing.", answer)); err != nil {
		return "", err
	}
	if err := r.workSteps(ctx, false); err != nil {
		return "", err
	}
	if err := r.say(ctx, r.outro()); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 100, "Done"); err != nil {
		return "", err
	}
	return fmt.Sprintf("%s completed %s (session lifetime: %s)", r.req.Employee.Name, r.topic, answer), nil
}

// Scenario E: fails on the first attempt, succeeds when retried.
func (r *run) failure(ctx context.Context) (string, error) {
	if r.req.Attempt > 1 {
		return r.work(ctx, false, fmt.Sprintf("_Retry #%d — picking up after the earlier failure._", r.req.Attempt-1))
	}
	if err := r.progress(ctx, 5, "Starting"); err != nil {
		return "", err
	}
	if err := r.readContext(ctx); err != nil {
		return "", err
	}
	if err := r.say(ctx, r.intro()); err != nil {
		return "", err
	}
	if err := r.step(ctx, "file.write", "Writing internal/auth/service.go", "+142 lines", 600*time.Millisecond, ActivityDone); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 55, "Testing"); err != nil {
		return "", err
	}
	if err := r.step(ctx, "shell", "go test ./internal/auth/...", "FAIL TestSessionExpiry", 800*time.Millisecond, ActivityFailed); err != nil {
		return "", err
	}
	return "", &ExecutionError{Reason: "go test ./internal/auth/... failed: TestSessionExpiry — expected the session to expire after 14 days but it was still valid (exit status 1).", Retryable: true}
}

// Scenario F.
func (r *run) decision(ctx context.Context) (string, error) {
	if err := r.progress(ctx, 5, "Starting"); err != nil {
		return "", err
	}
	if err := r.readContext(ctx); err != nil {
		return "", err
	}
	if err := r.say(ctx, r.intro()); err != nil {
		return "", err
	}
	if err := r.step(ctx, "research", "Comparing password hashing options", "bcrypt vs scrypt vs argon2id", 700*time.Millisecond, ActivityDone); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 50, "Decision reached"); err != nil {
		return "", err
	}
	if err := r.env.PublishDecision(ctx, Decision{
		Title:    "Hash passwords with Argon2id",
		Body:     "All new credentials use Argon2id (m=64MiB, t=2, p=2). bcrypt hashes are migrated on next login.",
		Evidence: []string{"OWASP Password Storage Cheat Sheet", "Benchmark: 48ms per hash on target hardware"},
	}); err != nil {
		return "", err
	}
	if err := r.say(ctx, "I've published the decision **Hash passwords with Argon2id** to the project context so everyone else works from the same assumption."); err != nil {
		return "", err
	}
	if err := r.workSteps(ctx, false); err != nil {
		return "", err
	}
	if err := r.say(ctx, r.outro()); err != nil {
		return "", err
	}
	if err := r.progress(ctx, 100, "Done"); err != nil {
		return "", err
	}
	return fmt.Sprintf("%s completed %s and published a decision", r.req.Employee.Name, r.topic), nil
}
