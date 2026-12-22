package executor

import (
	"context"
	"fmt"
	"strings"
)

// draftArtifact writes a deterministic Markdown document from the conversation transcript embedded in the prompt.
// It is a stand-in for a real model: it quotes and organises what was said, and invents nothing.
func (r *run) draftArtifact(ctx context.Context) (string, error) {
	kind := strings.TrimPrefix(r.req.Scenario, "artifact:")
	if err := r.progress(ctx, 20, "Reading the conversation"); err != nil {
		return "", err
	}
	transcript := r.req.Prompt
	if i := strings.Index(transcript, "Conversation so far:"); i >= 0 {
		transcript = transcript[i+len("Conversation so far:"):]
	}
	type line struct{ who, text string }
	var lines []line
	for _, block := range strings.Split(transcript, "\n\n") {
		if who, text, ok := strings.Cut(strings.TrimSpace(block), ": "); ok && len(who) < 40 && !strings.Contains(who, "\n") {
			lines = append(lines, line{who, firstSentence(text)})
		}
	}
	people := map[string]bool{}
	var order []string
	for _, l := range lines {
		if !people[l.who] {
			people[l.who] = true
			order = append(order, l.who)
		}
	}
	var b strings.Builder
	heading := map[string]string{"summary": "Progress summary", "handoff": "Handoff", "decision": "Decisions", "report": "Work report", "notes": "Notes", "custom": "Notes"}[kind]
	if heading == "" {
		heading = "Notes"
	}
	fmt.Fprintf(&b, "# %s\n\n", heading)
	fmt.Fprintf(&b, "_Drafted by %s (simulated, from %d messages with %s)._\n\n", r.req.Employee.Name, len(lines), orJoin(order))
	if len(lines) == 0 {
		b.WriteString("There is nothing in this conversation yet, so there is nothing to summarise.\n")
	} else {
		switch kind {
		case "handoff":
			b.WriteString("## Where things stand\n\n")
			b.WriteString(lines[len(lines)-1].who + " last said: " + lines[len(lines)-1].text + "\n\n## Context to carry over\n\n")
		case "decision":
			b.WriteString("## Decisions and rationale\n\n")
		case "report":
			b.WriteString("## What was done\n\n")
		default:
			b.WriteString("## Key points\n\n")
		}
		for i, l := range lines {
			if i >= 12 {
				fmt.Fprintf(&b, "- …and %d more messages\n", len(lines)-i)
				break
			}
			fmt.Fprintf(&b, "- **%s:** %s\n", l.who, l.text)
		}
		b.WriteString("\n## Next steps\n\n- Review the points above and confirm they are accurate.\n- Assign an owner to anything still open.\n")
	}
	if len(r.req.Attachments) > 0 {
		b.WriteString("\n## Referenced artifacts\n\n")
		for _, a := range r.req.Attachments {
			fmt.Fprintf(&b, "- %s (%s)\n", a.Name, a.Type)
		}
	}
	if err := r.progress(ctx, 60, "Writing"); err != nil {
		return "", err
	}
	if err := r.say(ctx, b.String()); err != nil {
		return "", err
	}
	return "Drafted " + strings.ToLower(heading), nil
}

func firstSentence(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if i := strings.IndexAny(s, ".!?\n"); i > 0 && i < 220 {
		return s[:i+1]
	}
	if len(s) > 220 {
		return s[:217] + "…"
	}
	return s
}

func orJoin(names []string) string {
	switch len(names) {
	case 0:
		return "no one"
	case 1:
		return names[0]
	}
	return strings.Join(names[:len(names)-1], ", ") + " and " + names[len(names)-1]
}
