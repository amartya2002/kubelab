package executor

import "testing"

func TestParseSlash(t *testing.T) {
	cmd, _, isSlash := ParseSlash("/compact")
	if !isSlash || cmd != "/compact" {
		t.Fatalf("want /compact slash, got %q %v", cmd, isSlash)
	}
	if !KnownSlash("/compact") || !KnownSlash("/help") {
		t.Fatal("registry must contain /compact and /help")
	}
	if KnownSlash("/nope") {
		t.Fatal("unknown slash must not be known")
	}
	if _, _, isSlash := ParseSlash("hello"); isSlash {
		t.Fatal("plain text is not slash")
	}
	if !IsCompact("  /compact  ") {
		t.Fatal("IsCompact must trim space")
	}
}
