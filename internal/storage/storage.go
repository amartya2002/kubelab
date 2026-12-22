// Package storage inspects and clears provider-owned local storage.
// Provider paths are declared in definitions.go; callers never construct paths.
package storage

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
)

type PathKind string

const (
	CachePath     PathKind = "cache"
	ProtectedPath PathKind = "protected"
)

type PathSpec struct {
	Name      string
	Relative  string
	Kind      PathKind
	Clearable bool
}

type Definition struct {
	ID          string
	Name        string
	Root        func(home string) string
	Paths       []PathSpec
	Description string
}

type PathReport struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	Kind      string `json:"kind"`
	Exists    bool   `json:"exists"`
	Bytes     int64  `json:"bytes"`
	Clearable bool   `json:"clearable"`
}

type Report struct {
	ProviderID     string       `json:"providerId"`
	ProviderName   string       `json:"providerName"`
	Description    string       `json:"description"`
	Root           string       `json:"root"`
	RootExists     bool         `json:"rootExists"`
	TotalBytes     int64        `json:"totalBytes"`
	CacheBytes     int64        `json:"cacheBytes"`
	ProtectedBytes int64        `json:"protectedBytes"`
	Paths          []PathReport `json:"paths"`
	CanOpen        bool         `json:"canOpen"`
	CanClear       bool         `json:"canClear"`
	ScannedAt      time.Time    `json:"scannedAt"`
}

type ClearResult struct {
	ProviderID   string    `json:"providerId"`
	RemovedBytes int64     `json:"removedBytes"`
	ClearedPaths []string  `json:"clearedPaths"`
	ClearedAt    time.Time `json:"clearedAt"`
}

type Manager interface {
	Inspect(context.Context, string) (Report, error)
	InspectAll(context.Context) ([]Report, error)
	ClearCache(context.Context, string) (ClearResult, error)
	Open(context.Context, string) error
}

type Registry struct {
	home string
	defs map[string]Definition
	mu   sync.Mutex
}

func New(home string) *Registry {
	if home == "" {
		home, _ = os.UserHomeDir()
	}
	return &Registry{home: home, defs: definitions()}
}

func (r *Registry) InspectAll(ctx context.Context) ([]Report, error) {
	ids := make([]string, 0, len(r.defs))
	for id := range r.defs {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	out := make([]Report, 0, len(ids))
	for _, id := range ids {
		report, err := r.Inspect(ctx, id)
		if err != nil {
			return nil, err
		}
		out = append(out, report)
	}
	return out, nil
}

func (r *Registry) Inspect(ctx context.Context, id string) (Report, error) {
	def, ok := r.defs[id]
	if !ok {
		return Report{}, fmt.Errorf("unknown provider storage %q", id)
	}
	root := filepath.Clean(def.Root(r.home))
	report := Report{ProviderID: def.ID, ProviderName: def.Name, Description: def.Description, Root: root, Paths: []PathReport{}, ScannedAt: time.Now().UTC()}
	if info, err := os.Stat(root); err == nil {
		report.RootExists = info.IsDir()
	} else if !errors.Is(err, os.ErrNotExist) {
		return Report{}, err
	}
	for _, spec := range def.Paths {
		path, err := safeJoin(root, spec.Relative)
		if err != nil {
			return Report{}, err
		}
		bytes, exists, err := size(ctx, path)
		if err != nil {
			return Report{}, err
		}
		item := PathReport{Name: spec.Name, Path: path, Kind: string(spec.Kind), Exists: exists, Bytes: bytes, Clearable: spec.Clearable}
		report.Paths = append(report.Paths, item)
		report.TotalBytes += bytes
		if spec.Kind == CachePath {
			report.CacheBytes += bytes
		}
		if spec.Kind == ProtectedPath {
			report.ProtectedBytes += bytes
		}
		if spec.Clearable && exists {
			report.CanClear = true
		}
	}
	report.CanOpen = report.RootExists
	return report, nil
}

func (r *Registry) ClearCache(ctx context.Context, id string) (ClearResult, error) {
	def, ok := r.defs[id]
	if !ok {
		return ClearResult{}, fmt.Errorf("unknown provider storage %q", id)
	}
	root := filepath.Clean(def.Root(r.home))
	before, err := r.Inspect(ctx, id)
	if err != nil {
		return ClearResult{}, err
	}
	result := ClearResult{ProviderID: id, ClearedPaths: []string{}, ClearedAt: time.Now().UTC()}
	for _, spec := range def.Paths {
		if !spec.Clearable {
			continue
		}
		path, err := safeJoin(root, spec.Relative)
		if err != nil {
			return ClearResult{}, err
		}
		if err := clearDirectory(path); err != nil {
			return ClearResult{}, fmt.Errorf("clear %s: %w", spec.Name, err)
		}
		result.ClearedPaths = append(result.ClearedPaths, path)
	}
	for _, item := range before.Paths {
		if item.Clearable {
			result.RemovedBytes += item.Bytes
		}
	}
	return result, nil
}

func (r *Registry) Open(ctx context.Context, id string) error {
	report, err := r.Inspect(ctx, id)
	if err != nil {
		return err
	}
	if !report.RootExists {
		return fmt.Errorf("provider storage directory does not exist: %s", report.Root)
	}
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.CommandContext(ctx, "open", report.Root)
	case "windows":
		cmd = exec.CommandContext(ctx, "explorer", report.Root)
	default:
		cmd = exec.CommandContext(ctx, "xdg-open", report.Root)
	}
	return cmd.Run()
}

func safeJoin(root, relative string) (string, error) {
	if filepath.IsAbs(relative) {
		return "", fmt.Errorf("storage path must be relative: %q", relative)
	}
	path := filepath.Clean(filepath.Join(root, relative))
	prefix := root + string(os.PathSeparator)
	if path != root && !strings.HasPrefix(path, prefix) {
		return "", fmt.Errorf("storage path escapes provider root: %q", relative)
	}
	return path, nil
}

func size(ctx context.Context, path string) (int64, bool, error) {
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	if !info.IsDir() {
		return info.Size(), true, nil
	}
	var total int64
	err = filepath.WalkDir(path, func(p string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		if p != path && entry.Type()&os.ModeSymlink != 0 {
			if entry.IsDir() {
				return fs.SkipDir
			}
			return nil
		}
		if !entry.IsDir() {
			info, err := entry.Info()
			if err != nil {
				return err
			}
			total += info.Size()
		}
		return nil
	})
	return total, true, err
}

func clearDirectory(path string) error {
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if !info.IsDir() || info.Mode()&os.ModeSymlink != 0 {
		return fmt.Errorf("refusing to clear non-directory path %s", path)
	}
	entries, err := os.ReadDir(path)
	if err != nil {
		return err
	}
	for _, entry := range entries {
		if err := os.RemoveAll(filepath.Join(path, entry.Name())); err != nil {
			return err
		}
	}
	return nil
}
