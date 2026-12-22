// Package agent lets AI employees act inside Relay itself (create employees, message each other, manage tasks...)
// under a policy the owner controls. Employees ask for actions in fenced ```relay blocks in their reply; Relay checks
// the policy and the limits, performs the allowed ones through the normal API, and records every one in an audit log.
package agent

// Capability is one thing an employee may be allowed to do.
type Capability struct {
	ID          string `json:"id"`
	Label       string `json:"label"`
	Description string `json:"description"`
	// Risk is low, medium or high; the settings page uses it to order and label the switches.
	Risk string `json:"risk"`
}

// Catalog lists every capability in display order.
var Catalog = []Capability{
	{"employees.create", "Create employees", "Add new AI employees to the workspace.", "high"},
	{"employees.update", "Edit employees", "Change another employee's name, role, bio or instructions.", "high"},
	{"employees.archive", "Archive employees", "Take employees out of active use.", "high"},
	{"employees.delete", "Delete employees", "Permanently delete employees with their messages and history. Archiving is the gentler choice.", "high"},
	{"messages.send", "Message other employees", "Send a message to an employee. That starts their run, which uses tokens.", "medium"},
	{"projects.create", "Create projects", "Add projects (never choosing a folder on disk).", "medium"},
	{"teams.manage", "Create and edit teams", "Create teams, rename them and add employees to them.", "medium"},
	{"teams.delete", "Delete teams", "Permanently delete teams. Members are kept.", "high"},
	{"projects.update", "Edit projects", "Rename projects and change their description or status.", "medium"},
	{"projects.delete", "Delete projects", "Permanently delete projects with their sub-projects, chats and tasks.", "high"},
	{"conversations.delete", "Delete conversations", "Permanently delete other conversations and their messages.", "high"},
	{"conversations.create", "Create conversations", "Start new conversations with chosen employees, such as \"Backend Discussions\".", "low"},
	{"conversations.update", "Update conversations", "Rename conversations and change who is in them.", "medium"},
	{"tasks.delete", "Delete tasks", "Permanently delete tasks.", "medium"},
	{"artifacts.delete", "Delete artifacts", "Permanently delete saved artifacts.", "medium"},
	{"context.write", "Write project context", "Save notes, decisions and findings that everyone on the project sees.", "medium"},
	{"context.delete", "Delete project context", "Permanently delete saved notes, decisions and findings.", "medium"},
	{"tasks.create", "Create tasks", "Add tasks to a project and assign them.", "low"},
	{"tasks.update", "Update tasks", "Change a task's status, priority, assignee or description.", "low"},
	{"artifacts.create", "Save artifacts", "Save documents, such as summaries or reports.", "low"},
}

func known(id string) bool {
	for _, c := range Catalog {
		if c.ID == id {
			return true
		}
	}
	return false
}

// Grant is the set of capabilities one employee holds. A capability that is missing or false is refused.
type Grant struct {
	Capabilities map[string]bool `json:"capabilities"`
}

// Assistant is the Relay Assistant's grant. Enabled is its master switch: off, the assistant may do nothing,
// whatever the capabilities below say.
type Assistant struct {
	Enabled      bool            `json:"enabled"`
	Capabilities map[string]bool `json:"capabilities"`
}

// Policy is the owner's rules for what employees may do in Relay. Nothing is allowed until the owner grants it, and
// grants are never inherited: the Relay Assistant has its own, and every other employee has exactly their own.
type Policy struct {
	Assistant Assistant `json:"assistant"`
	// AssistantID is the employee the Assistant grant applies to. The server fills it in on every load and ignores
	// whatever a client sends, so a request can never name a different employee as the assistant.
	AssistantID string `json:"assistantId"`
	// Employees holds the grant of every other employee, by employee ID.
	Employees map[string]Grant `json:"employees"`
	// MaxActionsPerRun caps actions in one reply; the rest are refused.
	MaxActionsPerRun int `json:"maxActionsPerRun"`
	// MaxMessagesPerRun caps messages to other employees in one reply (each one starts a run that costs tokens).
	MaxMessagesPerRun int `json:"maxMessagesPerRun"`
	// MaxDelegationDepth is how many employees deep a chain of messages may go (0 stops employees from messaging at all).
	MaxDelegationDepth int `json:"maxDelegationDepth"`
	// MaxEmployeesPerRun caps employees created in one reply.
	MaxEmployeesPerRun int `json:"maxEmployeesPerRun"`
	// NewEmployeesCanEditFiles decides whether employees created by employees may change files.
	NewEmployeesCanEditFiles bool `json:"newEmployeesCanEditFiles"`
}

// Default is the policy of a workspace that never touched the setting: nothing allowed, modest limits.
func Default() Policy {
	return Policy{Assistant: Assistant{Capabilities: map[string]bool{}}, Employees: map[string]Grant{},
		MaxActionsPerRun: 40, MaxMessagesPerRun: 10, MaxDelegationDepth: 3, MaxEmployeesPerRun: 10}
}

// known capabilities only, and only the ones that are switched on: a missing key already means "refused".
func cleanCaps(in map[string]bool) map[string]bool {
	out := map[string]bool{}
	for k, v := range in {
		if v && known(k) {
			out[k] = true
		}
	}
	return out
}

// Normalize drops unknown and switched-off capabilities and empty grants and clamps limits, so stored or submitted
// policies are always usable and equal rules always look equal.
func (p Policy) Normalize() Policy {
	p.Assistant.Capabilities = cleanCaps(p.Assistant.Capabilities)
	emps := map[string]Grant{}
	for id, g := range p.Employees {
		if id == "" || id == p.AssistantID {
			continue
		}
		if caps := cleanCaps(g.Capabilities); len(caps) > 0 {
			emps[id] = Grant{Capabilities: caps}
		}
	}
	p.Employees = emps
	p.MaxActionsPerRun = clamp(p.MaxActionsPerRun, 1, 200)
	p.MaxMessagesPerRun = clamp(p.MaxMessagesPerRun, 0, 50)
	p.MaxDelegationDepth = clamp(p.MaxDelegationDepth, 0, 8)
	p.MaxEmployeesPerRun = clamp(p.MaxEmployeesPerRun, 0, 50)
	return p
}

func clamp(v, lo, hi int) int { return max(lo, min(hi, v)) }

// Allowed reports whether the employee may use a capability. It is the one place that decides: the Relay Assistant
// follows the Assistant grant (and its master switch), everyone else follows their own grant, and anyone without
// one is refused.
func (p Policy) Allowed(employeeID, capability string) bool {
	if employeeID == "" || !known(capability) {
		return false
	}
	if employeeID == p.AssistantID {
		return p.Assistant.Enabled && p.Assistant.Capabilities[capability]
	}
	return p.Employees[employeeID].Capabilities[capability]
}

// AllowedCapabilities lists the capabilities the employee has, in catalog order.
func (p Policy) AllowedCapabilities(employeeID string) []string {
	var out []string
	for _, c := range Catalog {
		if p.Allowed(employeeID, c.ID) {
			out = append(out, c.ID)
		}
	}
	return out
}
