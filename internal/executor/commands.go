package executor

import (
	"strings"
)

// CommandKind tells the runner how to handle slash input. Only "turn" burns an
// LLM turn; "local" is answered from the database and "draft" starts an
// artifact draft (LLM output that streams into the artifact view, not chat).
type CommandKind string

const (
	CommandLocal CommandKind = "local"
	CommandTurn  CommandKind = "turn"
	CommandDraft CommandKind = "draft"
)

// Command describes one slash command Relay handles instead of treating input
// as a chat message. Frontend mirrors this list for discoverability; backend
// enforces it so unknown slash input never burns a turn.
type Command struct {
	Name        string
	Description string
	Usage       string
	Kind        CommandKind
	// Template selects the artifact prompt for draft commands (summary, handoff, ...).
	Template string
}

// Commands is the single registry for slash commands.
var Commands = []Command{
	{Name: "/help", Description: "List available slash commands", Usage: "/help", Kind: CommandLocal},
	{Name: "/new", Description: "Start a new conversation with the same people", Usage: "/new [title]", Kind: CommandLocal},
	{Name: "/fork", Description: "Send this chat to a new conversation (copies the transcript)", Usage: "/fork [title]", Kind: CommandLocal},
	{Name: "/rename", Description: "Rename this conversation", Usage: "/rename <title>", Kind: CommandLocal},
	{Name: "/keep", Description: "Keep this temporary chat in your history", Usage: "/keep", Kind: CommandLocal},
	{Name: "/add", Description: "Add people to this conversation", Usage: "/add @Name [@More...]", Kind: CommandLocal},
	{Name: "/remove", Description: "Remove people from this conversation", Usage: "/remove @Name [@More...]", Kind: CommandLocal},
	{Name: "/tasks", Description: "List this conversation's tasks (no AI call)", Usage: "/tasks [open|all]", Kind: CommandLocal},
	{Name: "/find", Description: "Search this workspace's messages (no AI call)", Usage: "/find <words>", Kind: CommandLocal},
	{Name: "/export", Description: "Download this conversation as markdown (no AI call)", Usage: "/export", Kind: CommandLocal},
	{Name: "/compact", Description: "Compact context with the active CLI", Usage: "/compact", Kind: CommandTurn},
	{Name: "/summary", Description: "Draft a progress summary (opens the artifact editor)", Usage: "/summary", Kind: CommandDraft, Template: "summary"},
	{Name: "/handoff", Description: "Draft a handoff note (opens the artifact editor)", Usage: "/handoff", Kind: CommandDraft, Template: "handoff"},
	{Name: "/report", Description: "Draft a work report (opens the artifact editor)", Usage: "/report", Kind: CommandDraft, Template: "report"},
	{Name: "/decisions", Description: "Draft the decisions list (opens the artifact editor)", Usage: "/decisions", Kind: CommandDraft, Template: "decision"},
	{Name: "/shutdown", Description: "Draft a full project summary before shutdown", Usage: "/shutdown", Kind: CommandDraft, Template: "shutdown"},
}

// ParseSlash splits "/cmd args" input. It reports whether the content is slash input.
func ParseSlash(content string) (cmd, args string, isSlash bool) {
	t := strings.TrimSpace(content)
	if !strings.HasPrefix(t, "/") {
		return "", "", false
	}
	fields := strings.Fields(t)
	if len(fields) == 0 {
		return "", "", false
	}
	name := strings.ToLower(fields[0])
	args = strings.TrimSpace(strings.TrimPrefix(t, fields[0]))
	return name, args, true
}

// KnownSlash reports whether name is a supported slash command.
func KnownSlash(name string) bool {
	for _, c := range Commands {
		if c.Name == name {
			return true
		}
	}
	return false
}

// LookupSlash returns the registry entry for a slash command.
func LookupSlash(name string) (Command, bool) {
	for _, c := range Commands {
		if c.Name == name {
			return c, true
		}
	}
	return Command{}, false
}

// SlashHelp renders the command list for errors and /help output.
func SlashHelp() string {
	var b strings.Builder
	b.WriteString("Available commands:\n")
	for _, c := range Commands {
		b.WriteString(c.Usage + " — " + c.Description + "\n")
	}
	return strings.TrimSpace(b.String())
}

// IsCompact reports whether the prompt is a compact request.
func IsCompact(prompt string) bool {
	cmd, _, isSlash := ParseSlash(prompt)
	return isSlash && cmd == "/compact"
}
