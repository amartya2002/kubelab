package executor

import (
	"os"
	"testing"
)

func TestLiveConfigPinsCodexLunaLow(t *testing.T) {
	os.Unsetenv("RELAY_LIVE_MODEL")
	os.Unsetenv("RELAY_LIVE_EFFORT")
	if got := LiveTestProviderOr("RELAY_LIVE"); got != "codex" {
		t.Fatalf("default live provider must be codex, got %q", got)
	}
	if got := LiveTestModelOr(); got != "gpt-6-luna" {
		t.Fatalf("default live model must be gpt-6-luna, got %q", got)
	}
	if got := LiveTestEffortOr(); got != "low" {
		t.Fatalf("default live effort must be low, got %q", got)
	}
	os.Setenv("RELAY_LIVE_MODEL", "custom")
	os.Setenv("RELAY_LIVE_EFFORT", "high")
	defer func() { os.Unsetenv("RELAY_LIVE_MODEL"); os.Unsetenv("RELAY_LIVE_EFFORT") }()
	if got := LiveTestModelOr(); got != "custom" {
		t.Fatalf("override must win, got %q", got)
	}
	if got := LiveTestEffortOr(); got != "high" {
		t.Fatalf("override must win, got %q", got)
	}
}

func TestCatalogIncludesLunaLow(t *testing.T) {
	p, ok := FindProvider("codex")
	if !ok {
		t.Fatal("codex provider missing")
	}
	found := false
	for _, m := range p.Models {
		if m.ID == "gpt-6-luna" {
			found = true
		}
	}
	if !found {
		t.Fatal("static catalog must include gpt-6-luna so validation passes without discovery")
	}
}
