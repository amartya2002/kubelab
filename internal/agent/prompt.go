package agent

import (
	"fmt"
	"strings"
)

// actionDef describes one action: the capability it needs and how an employee writes it.
type actionDef struct {
	Name       string
	Capability string
	Fields     string // shown to the employee; * marks a required field
}

var actions = []actionDef{
	{"create_employee", "employees.create", `name*, role*, bio, responsibilities, instructions`},
	{"update_employee", "employees.update", `employee* (name), name, role, bio, responsibilities, instructions`},
	{"archive_employee", "employees.archive", `employee* (name)`},
	{"delete_employee", "employees.delete", `employee* (name; not yourself)`},
	{"send_message", "messages.send", `to* (employee name), message*`},
	{"create_project", "projects.create", `name*, description, kind (software|marketing|business|operations|other)`},
	{"update_team", "teams.manage", `team* (name), name, description`},
	{"delete_team", "teams.delete", `team* (name)`},
	{"update_project", "projects.update", `project* (name), name, description, status (planning|active|paused|completed)`},
	{"delete_project", "projects.delete", `project* (name)`},
	{"delete_conversation", "conversations.delete", `conversation* (title or id; not this one)`},
	{"delete_task", "tasks.delete", `task* (title or id), project`},
	{"delete_artifact", "artifacts.delete", `artifact* (name)`},
	{"create_team", "teams.manage", `name*, description, parentTeam (parent team name), members (employee names; optional)`},
	{"create_subteam", "teams.manage", `name*, parentTeam* (existing parent team name), description, members (employee names; optional)`},
	{"add_team_members", "teams.manage", `team* (name), members* (employee names)`},
	{"write_context", "context.write", `kind* (note|decision|finding), title*, body, project (name; default: this project)`},
	{"delete_context", "context.delete", `title* (or id), project (name; default: this project)`},
	{"create_conversation", "conversations.create", `title*, project (name; default: this project, or none), members (employee names; you are always included)`},
	{"update_conversation", "conversations.update", `conversation* (title or id), title, members (employee names; replaces the list; you stay in)`},
	{"create_task", "tasks.create", `title*, description, project (name; default: this project), priority (low|medium|high|urgent), assignee (employee name), dueDate (YYYY-MM-DD)`},
	{"update_task", "tasks.update", `task* (title or id), project, status (todo|in_progress|blocked|in_review|done|cancelled), priority, assignee (employee name, "" to unassign), description, dueDate`},
	{"create_artifact", "artifacts.create", `name*, type (summary|handoff|decision|notes|report|custom), content*`},
}

func defFor(name string) (actionDef, bool) {
	for _, a := range actions {
		if a.Name == name {
			return a, true
		}
	}
	return actionDef{}, false
}

// Instructions is the short block added to an employee's instructions when they may act in Relay.
// It lists only the actions they are allowed, so a restricted employee never learns about the others.
// It is empty when the employee may do nothing.
func Instructions(p Policy, employeeID string) string {
	allowed := map[string]bool{}
	for _, c := range p.AllowedCapabilities(employeeID) {
		allowed[c] = true
	}
	if len(allowed) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString("You can act inside Relay (the company workspace), apart from your work on files. To do so, end your reply with one fenced block per action and nothing after it:\n```relay\n{\"action\":\"create_task\",\"title\":\"...\"}\n```\nRelay runs the blocks after your reply and tells the user the outcome. Name employees, projects and teams exactly. Teams support nested subteams: create the parent team first, then pass its name as parentTeam when creating each child. Members are optional. Only ask for what the user wants; never repeat an action. Delete actions are permanent: use them only when the user clearly asked, and name exactly what was asked.\nActions you may use (* required):\n")
	for _, a := range actions {
		if allowed[a.Capability] {
			fmt.Fprintf(&b, "- %s: %s\n", a.Name, a.Fields)
		}
	}
	fmt.Fprintf(&b, "Limits: at most %d actions per reply", p.MaxActionsPerRun)
	if allowed["messages.send"] {
		fmt.Fprintf(&b, ", %d messages to other employees", p.MaxMessagesPerRun)
	}
	if allowed["employees.create"] {
		fmt.Fprintf(&b, ", %d new employees", p.MaxEmployeesPerRun)
	}
	b.WriteString(". Anything beyond your permissions is refused.")
	return b.String()
}
