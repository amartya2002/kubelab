package api_test

import (
	"testing"
	"time"

	"github.com/psylog/relay/internal/api"
)

func TestLearningProgressAwardsXPOnce(t *testing.T) {
	e := newEnv(t)
	wid := e.bootstrap()
	path := "/api/w/" + wid + "/learning/progress"
	empty := e.ok(e.do("GET", path, nil), 200).Body
	if stats := empty["stats"].(map[string]any); stats["xp"] != float64(0) || stats["level"] != float64(1) || stats["streak"] != float64(0) {
		t.Fatalf("unexpected empty stats: %#v", stats)
	}
	first := e.ok(e.do("POST", path, map[string]any{"kind": "dsa", "itemId": "dynamic-programming", "action": "complete"}), 200).Body
	if first["awardedXp"] != float64(50) {
		t.Fatalf("first completion awarded %v, want 50", first["awardedXp"])
	}
	e.ok(e.do("POST", path, map[string]any{"kind": "dsa", "itemId": "dynamic-programming", "action": "uncomplete"}), 200)
	again := e.ok(e.do("POST", path, map[string]any{"kind": "dsa", "itemId": "dynamic-programming", "action": "complete"}), 200).Body
	if again["awardedXp"] != float64(0) {
		t.Fatalf("repeat completion awarded %v, want 0", again["awardedXp"])
	}
	fail := e.ok(e.do("POST", path, map[string]any{"kind": "sysdesign", "itemId": "caching", "action": "quiz", "score": 40}), 200).Body
	if fail["awardedXp"] != float64(0) {
		t.Fatalf("failing quiz awarded %v", fail["awardedXp"])
	}
	pass := e.ok(e.do("POST", path, map[string]any{"kind": "sysdesign", "itemId": "caching", "action": "quiz", "score": 100}), 200).Body
	if pass["awardedXp"] != float64(30) {
		t.Fatalf("passing quiz awarded %v, want 30", pass["awardedXp"])
	}
	stats := pass["stats"].(map[string]any)
	if stats["xp"] != float64(80) || stats["streak"] != float64(1) {
		t.Fatalf("unexpected stats: %#v", stats)
	}
	if done := stats["completed"].(map[string]any); done["dsa"] != float64(1) {
		t.Fatalf("completed counts: %#v", done)
	}
	e.ok(e.do("POST", path, map[string]any{"kind": "nope", "itemId": "x", "action": "complete"}), 422)
	e.ok(e.do("POST", path, map[string]any{"kind": "dsa", "itemId": "x", "action": "explode"}), 422)
	e.ok(e.do("POST", path, map[string]any{"kind": "dsa", "itemId": "x", "action": "quiz", "score": 101}), 422)
}

func TestLearningLevelAndStreak(t *testing.T) {
	cases := []struct{ xp, level, floor, next int64 }{{0, 1, 0, 100}, {99, 1, 0, 100}, {100, 2, 100, 300}, {299, 2, 100, 300}, {300, 3, 300, 600}, {1000, 5, 1000, 1500}}
	for _, c := range cases {
		l, f, n := api.LearningLevel(c.xp)
		if l != c.level || f != c.floor || n != c.next {
			t.Errorf("LearningLevel(%d) = %d,%d,%d want %d,%d,%d", c.xp, l, f, n, c.level, c.floor, c.next)
		}
	}
	now := time.Date(2026, 12, 2, 10, 0, 0, 0, time.UTC)
	cur, long := api.LearningStreak([]string{"2026-12-01", "2026-11-30", "2026-11-28", "2026-11-27", "2026-11-26", "2026-11-25"}, now)
	if cur != 2 || long != 4 {
		t.Fatalf("streak = %d,%d want 2,4", cur, long)
	}
	if cur, _ := api.LearningStreak([]string{"2026-11-29"}, now); cur != 0 {
		t.Fatalf("stale streak = %d", cur)
	}
}
