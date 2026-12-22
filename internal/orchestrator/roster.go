package orchestrator

import (
	"context"
	"fmt"
	"strings"

	"github.com/psylog/relay/internal/store"
)

// The roster snapshot is the core read context every execution carries: live counts
// and names for teams, subteams, employees and projects. The model answers "how many
// do I have" questions from it instead of claiming it cannot see the workspace.
// Sections that fail to load are left out rather than failing the execution.

type rosterTeam struct {
	Name        string
	Parent      string // parent team name, "" for top-level teams
	Members     []string
	MemberCount int64
	Projects    int64 // projects this team works on
}

type rosterEmployee struct {
	Name   string
	Role   string
	Status string
}

type rosterProject struct {
	Name   string
	Status string
}

const (
	maxRosterEmployees = 30
	maxRosterTeams     = 20
	maxTeamMembers     = 10
	maxRosterProjects  = 20
)

// teamLine renders one line: "Teams (2, including 1 subteam): Design (members: Ana, Sam); ...".
func teamLine(teams []rosterTeam) string {
	subs := 0
	for _, t := range teams {
		if t.Parent != "" {
			subs++
		}
	}
	head := fmt.Sprintf("Teams (%d", len(teams))
	if subs > 0 {
		head += fmt.Sprintf(", including %d subteam", subs)
		if subs > 1 {
			head += "s"
		}
	}
	head += ")"
	if len(teams) == 0 {
		return head + ": none yet"
	}
	parts := make([]string, 0, len(teams))
	for i, t := range teams {
		if i >= maxRosterTeams {
			parts = append(parts, fmt.Sprintf("+%d more", len(teams)-i))
			break
		}
		var p strings.Builder
		p.WriteString(t.Name)
		if t.Parent != "" {
			fmt.Fprintf(&p, ", subteam of %s", t.Parent)
		}
		switch {
		case len(t.Members) > 0:
			names := t.Members
			extra := ""
			if len(names) > maxTeamMembers {
				extra = fmt.Sprintf(", +%d more", len(names)-maxTeamMembers)
				names = names[:maxTeamMembers]
			}
			fmt.Fprintf(&p, " (members: %s%s)", strings.Join(names, ", "), extra)
		case t.MemberCount > 0:
			fmt.Fprintf(&p, " (%d member", t.MemberCount)
			if t.MemberCount > 1 {
				p.WriteString("s")
			}
			p.WriteString(")")
		default:
			p.WriteString(" (no members yet)")
		}
		parts = append(parts, p.String())
	}
	return head + ": " + strings.Join(parts, "; ")
}

// employeesLine renders one line: "Employees (3): Ana — Engineer; ...".
func employeesLine(employees []rosterEmployee) string {
	head := fmt.Sprintf("Employees (%d)", len(employees))
	if len(employees) == 0 {
		return head + ": none yet"
	}
	parts := make([]string, 0, len(employees))
	for i, e := range employees {
		if i >= maxRosterEmployees {
			parts = append(parts, fmt.Sprintf("+%d more", len(employees)-i))
			break
		}
		label := e.Name
		if e.Role != "" {
			label += " — " + e.Role
		}
		if e.Status != "" && e.Status != "idle" && e.Status != "active" {
			label += " (" + e.Status + ")"
		}
		parts = append(parts, label)
	}
	return head + ": " + strings.Join(parts, "; ")
}

// projectsLine renders one line: "Projects (1): Website [active]".
func projectsLine(projects []rosterProject) string {
	head := fmt.Sprintf("Projects (%d)", len(projects))
	if len(projects) == 0 {
		return head + ": none yet"
	}
	parts := make([]string, 0, len(projects))
	for i, p := range projects {
		if i >= maxRosterProjects {
			parts = append(parts, fmt.Sprintf("+%d more", len(projects)-i))
			break
		}
		label := p.Name
		if p.Status != "" {
			label += " [" + p.Status + "]"
		}
		parts = append(parts, label)
	}
	return head + ": " + strings.Join(parts, "; ")
}

// snapshotTeams loads teams with parent names and member names. ok is false when
// the team list itself could not be loaded; member names are best-effort.
func snapshotTeams(ctx context.Context, q *store.Queries, workspaceID string) (teams []rosterTeam, ok bool) {
	rows, err := q.ListTeams(ctx, workspaceID)
	if err != nil {
		return nil, false
	}
	byID := make(map[string]string, len(rows))
	for _, r := range rows {
		byID[r.ID] = r.Name
	}
	teams = make([]rosterTeam, 0, len(rows))
	for i, r := range rows {
		t := rosterTeam{Name: r.Name, MemberCount: r.MemberCount, Projects: r.ProjectCount}
		if r.ParentID != nil {
			t.Parent = byID[*r.ParentID]
		}
		if i < maxRosterTeams {
			if members, err := q.ListTeamMembers(ctx, r.ID); err == nil {
				for _, m := range members {
					t.Members = append(t.Members, m.Name)
				}
			}
		}
		teams = append(teams, t)
	}
	return teams, true
}

// snapshotEmployees loads active employees ordered by name. ok is false on error.
func snapshotEmployees(ctx context.Context, q *store.Queries, workspaceID string) (employees []rosterEmployee, ok bool) {
	rows, err := q.ListEmployees(ctx, store.ListEmployeesParams{WorkspaceID: workspaceID})
	if err != nil {
		return nil, false
	}
	employees = make([]rosterEmployee, 0, len(rows))
	for _, r := range rows {
		employees = append(employees, rosterEmployee{Name: r.Name, Role: r.Role, Status: r.Status})
	}
	return employees, true
}

// snapshotProjects loads active projects. ok is false on error.
func snapshotProjects(ctx context.Context, q *store.Queries, workspaceID string) (projects []rosterProject, ok bool) {
	rows, err := q.ListProjects(ctx, store.ListProjectsParams{WorkspaceID: workspaceID, Lim: maxRosterProjects})
	if err != nil {
		return nil, false
	}
	projects = make([]rosterProject, 0, len(rows))
	for _, r := range rows {
		projects = append(projects, rosterProject{Name: r.Name, Status: r.Status})
	}
	return projects, true
}

// workspaceSnapshot loads the live roster for an execution. It returns "" only when
// nothing could be loaded, so executions never fail because of roster queries.
func workspaceSnapshot(ctx context.Context, q *store.Queries, workspaceID string) string {
	var lines []string
	if teams, ok := snapshotTeams(ctx, q, workspaceID); ok {
		lines = append(lines, teamLine(teams))
	}
	if employees, ok := snapshotEmployees(ctx, q, workspaceID); ok {
		lines = append(lines, employeesLine(employees))
	}
	if projects, ok := snapshotProjects(ctx, q, workspaceID); ok {
		lines = append(lines, projectsLine(projects))
	}
	return strings.Join(lines, "\n")
}
