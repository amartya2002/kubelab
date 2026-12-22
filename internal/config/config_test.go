package config

import (
	"path/filepath"
	"testing"
)

func TestResolvePathsUsesKubeLabHomeAndKeepsLegacyOverride(t *testing.T) {
	kubelabHome := filepath.Join(t.TempDir(), "kubelab")
	t.Setenv("KUBELAB_HOME", kubelabHome)
	t.Setenv("RELAY_HOME", filepath.Join(t.TempDir(), "legacy"))
	paths, err := ResolvePaths()
	if err != nil {
		t.Fatal(err)
	}
	if got, want := paths.DBFile(), filepath.Join(kubelabHome, "data", "kubelab.db"); got != want {
		t.Fatalf("unexpected KubeLab paths: %#v", paths)
	}
}

func TestResolvePathsDefaultDoesNotReuseRelayDirectory(t *testing.T) {
	t.Setenv("KUBELAB_HOME", "")
	t.Setenv("RELAY_HOME", "")
	paths, err := ResolvePaths()
	if err != nil {
		t.Fatal(err)
	}
	if paths.DataDir == "" || filepath.Base(paths.DataDir) == "relay" || filepath.Base(paths.ConfigDir) == "relay" {
		t.Fatalf("KubeLab is sharing Relay's default data path: %#v", paths)
	}
	if filepath.Base(paths.DBFile()) != "kubelab.db" {
		t.Fatalf("unexpected database filename: %s", paths.DBFile())
	}
}
