package storage

import (
	"os"
	"path/filepath"
)

// Change provider paths here. Environment variables override roots without code changes:
// RELAY_CODEX_HOME, RELAY_CLAUDE_HOME and RELAY_OPENCODE_HOME.
func definitions() map[string]Definition {
	root := func(relayEnv, providerEnv, fallback string) func(string) string {
		return func(home string) string {
			if value := os.Getenv(relayEnv); value != "" {
				return value
			}
			if value := os.Getenv(providerEnv); value != "" {
				return value
			}
			return filepath.Join(home, fallback)
		}
	}
	dataRoot := func(home string) string {
		if value := os.Getenv("RELAY_OPENCODE_HOME"); value != "" {
			return value
		}
		if value := os.Getenv("XDG_DATA_HOME"); value != "" {
			return filepath.Join(value, "opencode")
		}
		return filepath.Join(home, ".local", "share", "opencode")
	}
	return map[string]Definition{
		"claude-code": {ID: "claude-code", Name: "Claude Code", Description: "CLI cache and local project data.", Root: root("RELAY_CLAUDE_HOME", "CLAUDE_CONFIG_DIR", ".claude"), Paths: []PathSpec{
			{Name: "Cache", Relative: "cache", Kind: CachePath, Clearable: true},
			{Name: "Session history and memory", Relative: "projects", Kind: ProtectedPath},
			{Name: "Plans", Relative: "plans", Kind: ProtectedPath},
		}},
		"codex": {ID: "codex", Name: "Codex", Description: "CLI cache and local session data.", Root: root("RELAY_CODEX_HOME", "CODEX_HOME", ".codex"), Paths: []PathSpec{
			{Name: "Cache", Relative: "cache", Kind: CachePath, Clearable: true},
			{Name: "Sessions", Relative: "sessions", Kind: ProtectedPath},
			{Name: "Archived sessions", Relative: "archived_sessions", Kind: ProtectedPath},
		}},
		"opencode": {ID: "opencode", Name: "OpenCode", Description: "CLI cache and local data.", Root: dataRoot, Paths: []PathSpec{
			{Name: "Cache", Relative: "cache", Kind: CachePath, Clearable: true},
			{Name: "Logs", Relative: "log", Kind: ProtectedPath},
			{Name: "Repository checkouts", Relative: "repos", Kind: ProtectedPath},
		}},
	}
}
