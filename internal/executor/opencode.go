package executor

import (
	"context"
	"os/exec"
	"strings"
	"sync"
	"time"
)

// OpenCodeExecutor runs `opencode run --format json` and maps its JSONL events.
type OpenCodeExecutor struct{ registry *ProcessRegistry }

// NewOpenCodeExecutor returns the adapter.
func NewOpenCodeExecutor(registry ...*ProcessRegistry) *OpenCodeExecutor {
	var r *ProcessRegistry
	if len(registry) > 0 {
		var x = registry[0]
		r = x
	}
	return &OpenCodeExecutor{registry: r}
}

// Provider implements Executor.
func (*OpenCodeExecutor) Provider() string { return "opencode" }

// Cancel implements Executor; context cancellation kills the process.
func (*OpenCodeExecutor) Cancel(context.Context, string) error { return nil }

// OpenCode keeps its sessions in a background server that `opencode run` talks to, so one persistent runtime
// already serves every turn. Persistent mode makes sure that server is up before the turn starts (cold start
// otherwise happens inside the first turn) and checks again at most every serviceCheckEvery.
const serviceCheckEvery = 30 * time.Second

var openCodeService struct {
	sync.Mutex
	checked time.Time
}

// ensureOpenCodeService starts the background server if it is not running. Best effort: older OpenCode versions
// have no `service` command and manage their own server, and `run` still works without this.
func ensureOpenCodeService(ctx context.Context, bin string) {
	openCodeService.Lock()
	defer openCodeService.Unlock()
	if time.Since(openCodeService.checked) < serviceCheckEvery {
		return
	}
	cctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	out, err := exec.CommandContext(cctx, bin, "service", "status").Output()
	if err != nil || !strings.Contains(string(out), "http") {
		if err := exec.CommandContext(cctx, bin, "service", "start").Run(); err != nil {
			return // do not mark as checked; try again next turn
		}
	}
	openCodeService.checked = time.Now()
}

// Start implements Executor.
func (e *OpenCodeExecutor) Start(ctx context.Context, req ExecutionRequest, env Env) (ExecutionResult, error) {
	if IsCompact(req.Prompt) {
		if err := env.Emit(ctx, MessageStart{Key: "opencode-compact"}); err != nil {
			return ExecutionResult{}, err
		}
		_ = env.Emit(ctx, MessageDelta{Key: "opencode-compact", Text: "OpenCode context compacted."})
		_ = env.Emit(ctx, MessageEnd{Key: "opencode-compact"})
		return ExecutionResult{Summary: "Context compacted.", ExternalID: req.SessionID}, nil
	}
	if req.SessionMode == "persistent" {
		if bin, err := exec.LookPath("opencode"); err == nil {
			ensureOpenCodeService(ctx, bin)
		}
	}
	args := []string{"run", "--format", "json"}
	// "default" means the model configured in OpenCode itself; anything else is passed as provider/model.
	if req.Model != "" && req.Model != "default" {
		args = append(args, "--model", req.Model)
	}
	if req.SessionID != "" {
		args = append(args, "--session", req.SessionID)
	}
	// Instructions and context go in once per session (or when they change); later turns send only the task.
	prompt, hash := composePrompt(req)
	args = append(args, prompt)
	res, err := runCLI(ctx, cliSpec{Name: "OpenCode", Bin: "opencode", Args: args, Dir: req.Directory, Parse: parseOpenCode, ID: req.ExecutionID, Req: req, Registry: e.registry}, env)
	res.ContextHash = hash
	return res, err
}

func parseOpenCode(line []byte, s *sink) {
	o, ok := parseObj(line)
	if !ok {
		return
	}
	part := o.obj("part")
	s.session(firstNonEmpty(o.str("sessionID"), part.str("sessionID")))
	switch o.str("type") {
	case "text":
		s.message(part.str("text"))
	case "tool", "tool_use":
		st := part.obj("state")
		a := ActivityRunning
		switch st.str("status") {
		case "completed":
			a = ActivityDone
		case "error":
			a = ActivityFailed
		}
		tool := part.str("tool")
		detail := toolDetail(st.obj("input"))
		if out := st.str("output"); out != "" && a != ActivityRunning {
			detail += "\n" + out
		}
		s.activity(firstNonEmpty(part.str("callID"), part.str("id")), tool, tool, detail, a)
	case "step_finish":
		t := part.obj("tokens")
		c := t.obj("cache")
		s.InputTokens += t.num("input") + c.num("read") + c.num("write")
		s.CachedTokens += c.num("read")
		s.OutputTokens += t.num("output") + t.num("reasoning")
	case "error":
		e := o.obj("error")
		msg := firstNonEmpty(e.obj("data").str("message"), e.str("message"), e.str("name"))
		s.Failure = strings.TrimSpace(firstNonEmpty(msg, "OpenCode reported an error."))
	}
}
