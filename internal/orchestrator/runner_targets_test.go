package orchestrator

import (
	"testing"

	"github.com/psylog/relay/internal/store"
)

func emp(id, name string) store.Employee {
	return store.Employee{ID: id, Name: name}
}

func TestPickTargetsWordBoundary(t *testing.T) {
	parts := []store.Employee{emp("1", "Sam"), emp("2", "Samson")}
	got := pickTargets(parts, "hi @Samson", nil)
	if len(got) != 1 || got[0].ID != "2" {
		t.Fatalf("want Samson only, got %+v", got)
	}
	got = pickTargets(parts, "hi @Sam,", nil)
	if len(got) != 1 || got[0].ID != "1" {
		t.Fatalf("want Sam only, got %+v", got)
	}
	got = pickTargets(parts, "hello", nil)
	if len(got) != 1 || got[0].ID != "1" {
		t.Fatalf("fallback must be first participant, got %+v", got)
	}
	got = pickTargets(parts, "hi @Sam", []string{"2"})
	if len(got) != 1 || got[0].ID != "2" {
		t.Fatalf("explicit mentions win, got %+v", got)
	}
}
