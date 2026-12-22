package orchestrator

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// Command metadata keys the frontend reads from the returned message to act
// without another round trip: navigate to a new conversation, or download a
// transcript. Everything else is visible in the message content itself.
const (
	metaCommand    = "command"
	metaNavigateTo = "navigateTo"
	metaDownload   = "download"
	metaFilename   = "filename"
	metaTemplate   = "template"
	metaExecution  = "executionId"
)

// draftTemplates maps draft slash commands to artifact prompt templates.
var draftTemplates = map[string]string{
	"/summary":   "summary",
	"/handoff":   "handoff",
	"/report":    "report",
	"/decisions": "decision",
	"/shutdown":  "shutdown",
}

// HandleCommand runs slash commands that need no LLM turn: conversation
// management and read-only lookups are answered straight from the database.
// It returns true when the input was a handled command. Draft commands start
// an artifact execution (LLM output streams to the artifact view, not chat).
func (r *Runner) HandleCommand(ctx context.Context, req TurnRequest) (TurnResult, bool, error) {
	cmd, args, isSlash := executor.ParseSlash(req.Content)
	if !isSlash {
		return TurnResult{}, false, nil
	}
	entry, ok := executor.LookupSlash(cmd)
	if !ok {
		return TurnResult{}, false, nil
	}
	switch entry.Kind {
	case executor.CommandTurn:
		return TurnResult{}, false, nil // normal LLM turn, handled by StartTurn
	case executor.CommandDraft:
		return r.startDraftCommand(ctx, req, draftTemplates[cmd])
	default:
		return r.runLocalCommand(ctx, req, cmd, args)
	}
}

func (r *Runner) commandMessage(ctx context.Context, tx *events.Tx, conv store.Conversation, userID, content string, meta map[string]any) (store.Message, error) {
	msg, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: conv.WorkspaceID, ConversationID: conv.ID,
		AuthorType: "system", AuthorID: "", Kind: "text", Content: content, Status: "complete", Metadata: jsonx.Of(meta)})
	if err != nil {
		return store.Message{}, err
	}
	if err := tx.Q.TouchConversation(ctx, conv.ID); err != nil {
		return store.Message{}, err
	}
	if _, err := tx.Emit(events.New{WorkspaceID: conv.WorkspaceID, Type: events.MessageCreated, ProjectID: conv.ProjectID, ConversationID: conv.ID,
		ActorType: "user", ActorID: userID, Payload: msg}); err != nil {
		return store.Message{}, err
	}
	return msg, nil
}

func (r *Runner) runLocalCommand(ctx context.Context, req TurnRequest, cmd, args string) (TurnResult, bool, error) {
	conv, err := r.db.R.GetConversation(ctx, store.GetConversationParams{WorkspaceID: req.WorkspaceID, ID: req.ConversationID})
	if err != nil {
		return TurnResult{}, true, apperr.NotFound("Conversation")
	}
	if conv.ArchivedAt != nil {
		return TurnResult{}, true, apperr.Conflict("This conversation is archived.")
	}
	switch cmd {
	case "/help":
		return r.commandResult(ctx, req, conv, executor.SlashHelp(), map[string]any{metaCommand: "help"})
	case "/new":
		return r.commandNew(ctx, req, conv, args, false)
	case "/fork":
		return r.commandNew(ctx, req, conv, args, true)
	case "/rename":
		return r.commandRename(ctx, req, conv, args)
	case "/keep":
		return r.commandKeep(ctx, req, conv)
	case "/add", "/remove":
		return r.commandParticipants(ctx, req, conv, cmd, args)
	case "/tasks":
		return r.commandTasks(ctx, req, conv, args)
	case "/find":
		return r.commandFind(ctx, req, conv, args)
	case "/export":
		return r.commandExport(ctx, req, conv)
	}
	return TurnResult{}, false, nil
}

func (r *Runner) commandResult(ctx context.Context, req TurnRequest, conv store.Conversation, content string, meta map[string]any) (TurnResult, bool, error) {
	var msg store.Message
	err := r.bus.Tx(ctx, func(tx *events.Tx) error {
		var err error
		msg, err = r.commandMessage(ctx, tx, conv, req.UserID, content, meta)
		return err
	})
	if err != nil {
		return TurnResult{}, true, err
	}
	return TurnResult{Message: msg, Executions: []store.Execution{}}, true, nil
}

// commandNew creates a conversation copying project, kind, provider config and
// participants. /fork additionally copies the recent text transcript so the new
// chat starts with the same context. No LLM call is made.
func (r *Runner) commandNew(ctx context.Context, req TurnRequest, conv store.Conversation, args string, fork bool) (TurnResult, bool, error) {
	title := strings.TrimSpace(args)
	if title == "" {
		if fork {
			title = "Fork: " + conv.Title
		}
		if title == "" || title == "Fork: " {
			title = "New conversation"
		}
	}
	if len(title) > 160 {
		title = title[:157] + "..."
	}
	parts, err := r.db.R.ListConversationParticipants(ctx, conv.ID)
	if err != nil {
		return TurnResult{}, true, err
	}
	var copied int
	var msg store.Message
	var target store.Conversation
	err = r.bus.Tx(ctx, func(tx *events.Tx) error {
		var err error
		target, err = tx.Q.CreateConversation(ctx, store.CreateConversationParams{ID: ids.New(ids.Conversation), WorkspaceID: conv.WorkspaceID, ProjectID: conv.ProjectID, Kind: conv.Kind,
			Title: title, Provider: conv.Provider, Model: conv.Model, Effort: conv.Effort, CreatedBy: req.UserID})
		if err != nil {
			return err
		}
		for _, p := range parts {
			if err := tx.Q.AddConversationParticipant(ctx, store.AddConversationParticipantParams{ConversationID: target.ID, EmployeeID: p.ID}); err != nil {
				return err
			}
		}
		if _, err := tx.Emit(events.New{WorkspaceID: conv.WorkspaceID, Type: events.ConversationNew, ProjectID: target.ProjectID, ConversationID: target.ID,
			ActorType: "user", ActorID: req.UserID, Summary: "Conversation started: " + target.Title, Payload: target}); err != nil {
			return err
		}
		if fork {
			rows, err := tx.Q.ListMessages(ctx, store.ListMessagesParams{ConversationID: conv.ID, Lim: 50})
			if err != nil {
				return err
			}
			for i := len(rows) - 1; i >= 0; i-- { // oldest first; ListMessages is newest first
				m := rows[i]
				if m.Kind != "text" || strings.TrimSpace(m.Content) == "" {
					continue
				}
				if strings.HasPrefix(strings.TrimSpace(m.Content), "/") {
					continue // slash invocations are actions, not context
				}
				if _, err := tx.Q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: target.WorkspaceID, ConversationID: target.ID,
					AuthorType: m.AuthorType, AuthorID: m.AuthorID, Kind: "text", Content: m.Content, Status: "complete", Metadata: jsonx.Of(map[string]any{"forkedFrom": conv.ID})}); err != nil {
					return err
				}
				copied++
			}
		}
		note := fmt.Sprintf("Started [%s](conversation %s) with the same people.", target.Title, target.ID)
		if fork {
			note = fmt.Sprintf("Sent this chat to [%s](conversation %s): %d messages copied, same people.", target.Title, target.ID, copied)
		}
		msg, err = r.commandMessage(ctx, tx, conv, req.UserID, note, map[string]any{metaCommand: "new", metaNavigateTo: target.ID})
		return err
	})
	if err != nil {
		return TurnResult{}, true, err
	}
	return TurnResult{Message: msg, Executions: []store.Execution{}}, true, nil
}

func (r *Runner) commandRename(ctx context.Context, req TurnRequest, conv store.Conversation, args string) (TurnResult, bool, error) {
	title := strings.TrimSpace(args)
	if title == "" {
		return TurnResult{}, true, apperr.Invalid("Usage: /rename <title>")
	}
	if len(title) > 160 {
		title = title[:157] + "..."
	}
	var msg store.Message
	err := r.bus.Tx(ctx, func(tx *events.Tx) error {
		out, err := tx.Q.UpdateConversation(ctx, store.UpdateConversationParams{Title: title, Provider: conv.Provider, Model: conv.Model, Effort: conv.Effort,
			ArchivedAt: conv.ArchivedAt, Kind: conv.Kind, ExpiresAt: conv.ExpiresAt, WorkspaceID: conv.WorkspaceID, ID: conv.ID})
		if err != nil {
			return err
		}
		if _, err := tx.Emit(events.New{WorkspaceID: conv.WorkspaceID, Type: events.ConversationUpd, ProjectID: conv.ProjectID, ConversationID: conv.ID,
			ActorType: "user", ActorID: req.UserID, Payload: out}); err != nil {
			return err
		}
		msg, err = r.commandMessage(ctx, tx, conv, req.UserID, "Renamed to "+title+".", map[string]any{metaCommand: "rename"})
		return err
	})
	if err != nil {
		return TurnResult{}, true, err
	}
	return TurnResult{Message: msg, Executions: []store.Execution{}}, true, nil
}

func (r *Runner) commandKeep(ctx context.Context, req TurnRequest, conv store.Conversation) (TurnResult, bool, error) {
	if conv.Kind != "temporary" {
		return r.commandResult(ctx, req, conv, "This chat is already in your history.", map[string]any{metaCommand: "keep"})
	}
	kind := "general"
	if conv.ProjectID != "" {
		kind = "project"
	}
	var msg store.Message
	err := r.bus.Tx(ctx, func(tx *events.Tx) error {
		out, err := tx.Q.UpdateConversation(ctx, store.UpdateConversationParams{Title: conv.Title, Provider: conv.Provider, Model: conv.Model, Effort: conv.Effort,
			ArchivedAt: conv.ArchivedAt, Kind: kind, ExpiresAt: nil, WorkspaceID: conv.WorkspaceID, ID: conv.ID})
		if err != nil {
			return err
		}
		if _, err := tx.Emit(events.New{WorkspaceID: conv.WorkspaceID, Type: events.ConversationUpd, ProjectID: conv.ProjectID, ConversationID: conv.ID,
			ActorType: "user", ActorID: req.UserID, Payload: out}); err != nil {
			return err
		}
		msg, err = r.commandMessage(ctx, tx, conv, req.UserID, "Kept. This chat is now in your history.", map[string]any{metaCommand: "keep"})
		return err
	})
	if err != nil {
		return TurnResult{}, true, err
	}
	return TurnResult{Message: msg, Executions: []store.Execution{}}, true, nil
}

// commandParticipants adds or removes people by @name. Names resolve against
// the workspace roster (not just current participants) so /add can invite
// anyone; matching is case-insensitive and exact on the full name.
func (r *Runner) commandParticipants(ctx context.Context, req TurnRequest, conv store.Conversation, cmd, args string) (TurnResult, bool, error) {
	want := parseNames(args)
	if len(want) == 0 {
		return TurnResult{}, true, apperr.Invalid(fmt.Sprintf("Usage: %s @Name [@More...]", cmd))
	}
	all, err := r.db.R.ListEmployees(ctx, store.ListEmployeesParams{WorkspaceID: req.WorkspaceID})
	if err != nil {
		return TurnResult{}, true, err
	}
	byName := map[string]store.Employee{}
	for _, e := range all {
		byName[strings.ToLower(strings.TrimSpace(e.Name))] = e
	}
	var ids []string
	var missing []string
	for _, n := range want {
		if e, ok := byName[strings.ToLower(n)]; ok {
			ids = append(ids, e.ID)
		} else {
			missing = append(missing, n)
		}
	}
	if len(missing) > 0 {
		return TurnResult{}, true, apperr.Invalid("No employee called " + strings.Join(missing, ", ") + ".")
	}
	current, err := r.db.R.ListConversationParticipants(ctx, conv.ID)
	if err != nil {
		return TurnResult{}, true, err
	}
	have := map[string]store.Employee{}
	for _, p := range current {
		have[p.ID] = p
	}
	var changed []string
	var msg store.Message
	err = r.bus.Tx(ctx, func(tx *events.Tx) error {
		if cmd == "/add" {
			for _, id := range ids {
				if _, ok := have[id]; ok {
					continue
				}
				if err := tx.Q.AddConversationParticipant(ctx, store.AddConversationParticipantParams{ConversationID: conv.ID, EmployeeID: id}); err != nil {
					return err
				}
				changed = append(changed, byName[strings.ToLower(employeeNameByID(all, id))].Name)
			}
		} else {
			keep := map[string]bool{}
			for _, p := range current {
				keep[p.ID] = true
			}
			for _, id := range ids {
				delete(keep, id)
				if _, ok := have[id]; ok {
					changed = append(changed, have[id].Name)
				}
			}
			if len(keep) == 0 {
				return apperr.Invalid("A conversation needs at least one person.")
			}
			var next []string
			for id := range keep {
				next = append(next, id)
			}
			if err := tx.Q.ClearConversationParticipants(ctx, conv.ID); err != nil {
				return err
			}
			for _, id := range next {
				if err := tx.Q.AddConversationParticipant(ctx, store.AddConversationParticipantParams{ConversationID: conv.ID, EmployeeID: id}); err != nil {
					return err
				}
			}
		}
		if _, err := tx.Emit(events.New{WorkspaceID: conv.WorkspaceID, Type: events.ConversationUpd, ProjectID: conv.ProjectID, ConversationID: conv.ID,
			ActorType: "user", ActorID: req.UserID, Payload: conv}); err != nil {
			return err
		}
		verb := "Added "
		if cmd == "/remove" {
			verb = "Removed "
		}
		text := verb + strings.Join(changed, ", ") + "."
		if len(changed) == 0 {
			text = "No changes: they are " + map[string]string{"/add": "already here", "/remove": "not here"}[cmd] + "."
		}
		var err error
		msg, err = r.commandMessage(ctx, tx, conv, req.UserID, text, map[string]any{metaCommand: strings.TrimPrefix(cmd, "/")})
		return err
	})
	if err != nil {
		return TurnResult{}, true, err
	}
	return TurnResult{Message: msg, Executions: []store.Execution{}}, true, nil
}

func employeeNameByID(all []store.Employee, id string) string {
	for _, e := range all {
		if e.ID == id {
			return e.Name
		}
	}
	return id
}

// parseNames splits "@Ana @Sam" (or bare names) into name list.
func parseNames(args string) []string {
	var out []string
	for _, f := range strings.Fields(args) {
		n := strings.Trim(strings.TrimPrefix(f, "@"), ",")
		if n != "" {
			out = append(out, n)
		}
	}
	return out
}

// commandTasks lists the conversation project's tasks (or the whole
// workspace when the chat has no project). Pure database read, no LLM call.
func (r *Runner) commandTasks(ctx context.Context, req TurnRequest, conv store.Conversation, args string) (TurnResult, bool, error) {
	showAll := strings.ToLower(strings.TrimSpace(args)) == "all"
	rows, err := r.db.R.ListTasks(ctx, store.ListTasksParams{WorkspaceID: req.WorkspaceID, ProjectID: conv.ProjectID, Lim: 30})
	if err != nil {
		return TurnResult{}, true, err
	}
	var lines []string
	open := 0
	for _, t := range rows {
		if t.Status == "done" || t.Status == "cancelled" {
			if !showAll {
				continue
			}
		}
		if t.Status != "done" && t.Status != "cancelled" {
			open++
		}
		assignee := ""
		if t.AssigneeID != nil && *t.AssigneeID != "" {
			if e, err := r.db.R.GetEmployee(ctx, store.GetEmployeeParams{WorkspaceID: req.WorkspaceID, ID: *t.AssigneeID}); err == nil {
				assignee = " · " + e.Name
			}
		}
		lines = append(lines, fmt.Sprintf("• %s [%s]%s", t.Title, strings.ReplaceAll(t.Status, "_", " "), assignee))
	}
	head := fmt.Sprintf("Tasks (%d open)", open)
	if showAll {
		head = fmt.Sprintf("Tasks (%d open, %d total)", open, len(rows))
	}
	if conv.ProjectID == "" {
		head += " across the workspace"
	}
	content := head + ": none."
	if len(lines) > 0 {
		content = head + ":\n" + strings.Join(lines, "\n")
	}
	return r.commandResult(ctx, req, conv, content, map[string]any{metaCommand: "tasks"})
}

// commandFind searches workspace messages and lists where the words appear.
// Pure database read, no LLM call.
func (r *Runner) commandFind(ctx context.Context, req TurnRequest, conv store.Conversation, args string) (TurnResult, bool, error) {
	q := strings.TrimSpace(args)
	if q == "" {
		return TurnResult{}, true, apperr.Invalid("Usage: /find <words>")
	}
	rows, err := r.db.R.SearchMessages(ctx, store.SearchMessagesParams{WorkspaceID: req.WorkspaceID, Q: &q, Lim: 8})
	if err != nil {
		return TurnResult{}, true, err
	}
	if len(rows) == 0 {
		return r.commandResult(ctx, req, conv, "No messages match "+q+".", map[string]any{metaCommand: "find"})
	}
	lines := make([]string, 0, len(rows))
	for _, m := range rows {
		excerpt := strings.TrimSpace(strings.Join(strings.Fields(m.Content), " "))
		if len(excerpt) > 120 {
			excerpt = excerpt[:117] + "..."
		}
		who := "User"
		if m.AuthorType == "employee" {
			who = "Employee"
		}
		lines = append(lines, fmt.Sprintf("• %s in %s: %s — %s", who, m.ConversationTitle, excerpt, m.ConversationID))
	}
	return r.commandResult(ctx, req, conv, fmt.Sprintf("Matches for %q:\n%s", q, strings.Join(lines, "\n")), map[string]any{metaCommand: "find"})
}

// commandExport renders the conversation transcript as markdown. The frontend
// downloads it from the message metadata; the database is only read.
func (r *Runner) commandExport(ctx context.Context, req TurnRequest, conv store.Conversation) (TurnResult, bool, error) {
	rows, err := r.db.R.ListMessages(ctx, store.ListMessagesParams{ConversationID: conv.ID, Lim: 500})
	if err != nil {
		return TurnResult{}, true, err
	}
	names := map[string]string{"": "System"}
	parts, _ := r.db.R.ListConversationParticipants(ctx, conv.ID)
	for _, p := range parts {
		names[p.ID] = p.Name
	}
	var b strings.Builder
	fmt.Fprintf(&b, "# %s\n\n", conv.Title)
	for i := len(rows) - 1; i >= 0; i-- { // oldest first
		m := rows[i]
		if m.Kind != "text" || strings.TrimSpace(m.Content) == "" {
			continue
		}
		who := "User"
		if m.AuthorType == "employee" {
			who = names[m.AuthorID]
		} else if m.AuthorType == "system" {
			who = "System"
		}
		fmt.Fprintf(&b, "## %s · %s\n\n%s\n\n", who, m.CreatedAt, strings.TrimSpace(m.Content))
	}
	filename := "conversation.md"
	if t := strings.TrimSpace(conv.Title); t != "" {
		filename = strings.ToLower(strings.Join(strings.Fields(t), "-")) + ".md"
	}
	return r.commandResult(ctx, req, conv, "Exported this conversation. The download should start automatically.",
		map[string]any{metaCommand: "export", metaDownload: b.String(), metaFilename: filename})
}

// draftPrompts mirrors the default artifact prompts (see api/artifacts.go).
// Workspace overrides in settings.prompts win over these defaults.
var draftPrompts = map[string]struct{ Type, Prompt string }{
	"summary":  {Type: "summary", Prompt: "Summarize the progress of this conversation. Cover what was asked, what has been done, and what is still open. Use short sections and bullet points."},
	"handoff":  {Type: "handoff", Prompt: "Write a handoff note for whoever continues this work. Include the goal, the current state, decisions already made, open questions, and the recommended next steps."},
	"report":   {Type: "report", Prompt: "Write a short work report: what was accomplished, what changed, any problems encountered, and what remains. Keep it factual and suitable for sharing."},
	"decision": {Type: "decision", Prompt: "List the decisions made in this conversation. For each, state the decision, the reasoning behind it, and any alternatives that were rejected."},
	"shutdown": {Type: "summary", Prompt: "Write a full, detailed project summary so work can resume cold after the machine is shut down. Cover: the project goal and scope; current state of the work (done, in progress, not started); the architecture and key files or components touched, with paths; decisions made and why; open questions, blockers and risks; commands, environment or setup needed to continue; uncommitted or half-finished changes; and an ordered list of next steps. Be specific and factual, with no filler. This replaces any earlier project summary, so keep everything still true and update what changed."},
}

// resolveDraftPrompt returns the instruction and artifact type for a draft
// template, applying the workspace's saved prompt overrides.
func (r *Runner) resolveDraftPrompt(ctx context.Context, workspaceID, template string) (instruction, kind string) {
	def, ok := draftPrompts[template]
	if !ok {
		return "", ""
	}
	instruction, kind = def.Prompt, def.Type
	if ws, err := r.db.R.GetWorkspace(ctx, workspaceID); err == nil {
		var settings map[string]any
		if err := json.Unmarshal(ws.Settings, &settings); err == nil {
			if saved, ok := settings["prompts"].(map[string]any); ok {
				if v, ok := saved[template].(string); ok && strings.TrimSpace(v) != "" {
					instruction = strings.TrimSpace(v)
				}
			}
		}
	}
	return instruction, kind
}

// startDraftCommand starts an artifact draft from a slash command (for example
// /summary). The LLM output streams to the artifact view, not the chat, and
// the message metadata tells the frontend which template started.
func (r *Runner) startDraftCommand(ctx context.Context, req TurnRequest, template string) (TurnResult, bool, error) {
	instruction, kind := r.resolveDraftPrompt(ctx, req.WorkspaceID, template)
	if instruction == "" {
		return TurnResult{}, true, apperr.Invalid("Unknown artifact command.")
	}
	exec, err := r.StartDraft(ctx, DraftRequest{WorkspaceID: req.WorkspaceID, ConversationID: req.ConversationID, UserID: req.UserID, Instruction: instruction, Kind: kind})
	if err != nil {
		return TurnResult{}, true, err
	}
	conv, err := r.db.R.GetConversation(ctx, store.GetConversationParams{WorkspaceID: req.WorkspaceID, ID: req.ConversationID})
	if err != nil {
		return TurnResult{Executions: []store.Execution{exec}}, true, nil
	}
	res, _, err := r.commandResult(ctx, req, conv, "Drafting "+template+"… open Artifacts to review it.",
		map[string]any{metaCommand: "artifact", metaTemplate: template, metaExecution: exec.ID})
	if err != nil {
		return TurnResult{Executions: []store.Execution{exec}}, true, nil
	}
	res.Executions = []store.Execution{exec}
	return res, true, nil
}
