package storage

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestCodexStorageReportsAndClearsOnlyCache(t *testing.T) {
	home := t.TempDir()
	cache := filepath.Join(home, ".codex", "cache")
	sessions := filepath.Join(home, ".codex", "sessions")
	if err := os.MkdirAll(cache, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(sessions, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(cache, "model.bin"), []byte("cache"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(sessions, "thread.jsonl"), []byte("keep"), 0o600); err != nil {
		t.Fatal(err)
	}

	r := New(home)
	report, err := r.Inspect(context.Background(), "codex")
	if err != nil {
		t.Fatal(err)
	}
	if report.CacheBytes != 5 || report.ProtectedBytes != 4 || report.TotalBytes != 9 {
		t.Fatalf("unexpected sizes: %+v", report)
	}

	result, err := r.ClearCache(context.Background(), "codex")
	if err != nil {
		t.Fatal(err)
	}
	if result.RemovedBytes != 5 {
		t.Fatalf("removed %d bytes, want 5", result.RemovedBytes)
	}
	if _, err := os.Stat(filepath.Join(cache, "model.bin")); !os.IsNotExist(err) {
		t.Fatalf("cache file remains: %v", err)
	}
	if _, err := os.Stat(filepath.Join(sessions, "thread.jsonl")); err != nil {
		t.Fatalf("protected session removed: %v", err)
	}
}

func TestSafeJoinRejectsEscape(t *testing.T) {
	if _, err := safeJoin(filepath.Join(t.TempDir(), "provider"), "../../outside"); err == nil {
		t.Fatal("path escape accepted")
	}
}
