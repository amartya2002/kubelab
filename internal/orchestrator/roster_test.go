package orchestrator

import (
	"strings"
	"testing"
)

func TestTeamLineCountsSubteams(t *testing.T) {
	got := teamLine([]rosterTeam{
		{Name: "Design", Members: []string{"Ana", "Sam"}, MemberCount: 2},
		{Name: "Web", Parent: "Design", Members: []string{"Sam"}, MemberCount: 1},
	})
	if !strings.HasPrefix(got, "Teams (2, including 1 subteam):") {
		t.Fatalf("wrong head: %q", got)
	}
	for _, want := range []string{"Design (members: Ana, Sam)", "Web, subteam of Design (members: Sam)"} {
		if !strings.Contains(got, want) {
			t.Errorf("missing %q in %q", want, got)
		}
	}
}

func TestTeamLineEmpty(t *testing.T) {
	if got := teamLine(nil); got != "Teams (0): none yet" {
		t.Fatalf("got %q", got)
	}
}

func TestEmployeesLine(t *testing.T) {
	got := employeesLine([]rosterEmployee{
		{Name: "Ana", Role: "Engineer", Status: "idle"},
		{Name: "Sam", Role: "QA lead", Status: "working"},
	})
	if !strings.HasPrefix(got, "Employees (2):") {
		t.Fatalf("wrong head: %q", got)
	}
	for _, want := range []string{"Ana — Engineer", "Sam — QA lead (working)"} {
		if !strings.Contains(got, want) {
			t.Errorf("missing %q in %q", want, got)
		}
	}
	if got := employeesLine(nil); got != "Employees (0): none yet" {
		t.Fatalf("got %q", got)
	}
}

func TestProjectsLine(t *testing.T) {
	got := projectsLine([]rosterProject{{Name: "Website", Status: "active"}})
	if got != "Projects (1): Website [active]" {
		t.Fatalf("got %q", got)
	}
	if got := projectsLine(nil); got != "Projects (0): none yet" {
		t.Fatalf("got %q", got)
	}
}
