package agent

import (
	"encoding/json"
	"regexp"
	"strings"
)

// Call is one action an employee asked for.
type Call struct {
	Name string
	Args map[string]any
	// Err is set when the block could not be read as an action.
	Err string
}

var fence = regexp.MustCompile("(?s)```relay[ \\t]*\\r?\\n(.*?)```")

// Extract removes the ```relay blocks from an employee's reply and returns the reply without them plus the
// actions they asked for. A block holds one JSON object or a JSON array of objects.
func Extract(text string) (clean string, calls []Call) {
	if !strings.Contains(text, "```relay") {
		return text, nil
	}
	clean = fence.ReplaceAllStringFunc(text, func(block string) string {
		m := fence.FindStringSubmatch(block)
		calls = append(calls, parseBlock(strings.TrimSpace(m[1]))...)
		return ""
	})
	return strings.TrimSpace(clean), calls
}

func parseBlock(body string) []Call {
	var raws []json.RawMessage
	if strings.HasPrefix(body, "[") {
		if err := json.Unmarshal([]byte(body), &raws); err != nil {
			return []Call{{Err: "The action block is not valid JSON: " + err.Error()}}
		}
	} else {
		raws = []json.RawMessage{json.RawMessage(body)}
	}
	var out []Call
	for _, r := range raws {
		var args map[string]any
		if err := json.Unmarshal(r, &args); err != nil {
			out = append(out, Call{Err: "The action block is not valid JSON: " + err.Error()})
			continue
		}
		name, _ := args["action"].(string)
		delete(args, "action")
		if name == "" {
			out = append(out, Call{Err: `The action block has no "action" field.`})
			continue
		}
		out = append(out, Call{Name: name, Args: args})
	}
	return out
}
