package api

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
)

// Directory browsing for the project folder picker. The service only runs on the owner's machine
// (loopback, authenticated, CSRF-protected), and these endpoints only ever list directory names and
// metadata: they never read or return file contents.

type fsEntry struct {
	Name   string `json:"name"`
	Path   string `json:"path"`
	Hidden bool   `json:"hidden"`
	IsRepo bool   `json:"isRepo"` // contains a .git directory
}

type fsPlace struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

const maxDirEntries = 1000

func (s *Server) mountFS(r chi.Router) {
	r.Post("/fs/pick", s.act(func(c *Ctx) (any, error) {
		path, err := pickNativeFolder(c.R.Context())
		if err != nil {
			return nil, apperr.Invalid(err.Error())
		}
		return map[string]string{"path": path}, nil
	}))
	r.Get("/fs/browse", s.get(func(c *Ctx) (any, error) {
		home, _ := os.UserHomeDir()
		path := c.Query("path")
		if path == "" {
			path = home
		}
		path = filepath.Clean(path)
		if !filepath.IsAbs(path) {
			return nil, apperr.Field("path", "must be an absolute path")
		}
		info, err := os.Stat(path)
		if err != nil {
			return nil, apperr.Invalid(describeFSError(path, err))
		}
		if !info.IsDir() {
			return nil, apperr.Invalid(path + " is a file, not a folder.")
		}
		list, err := os.ReadDir(path)
		if err != nil {
			return nil, apperr.Invalid(describeFSError(path, err))
		}
		showHidden := c.Query("showHidden") == "true"
		entries := make([]fsEntry, 0, len(list))
		truncated := false
		for _, de := range list {
			name := de.Name()
			hidden := strings.HasPrefix(name, ".")
			if hidden && !showHidden {
				continue
			}
			full := filepath.Join(path, name)
			isDir := de.IsDir()
			if !isDir && de.Type()&os.ModeSymlink != 0 { // follow symlinks that point at folders
				if st, err := os.Stat(full); err == nil && st.IsDir() {
					isDir = true
				}
			}
			if !isDir {
				continue
			}
			if len(entries) >= maxDirEntries {
				truncated = true
				break
			}
			_, gitErr := os.Stat(filepath.Join(full, ".git"))
			entries = append(entries, fsEntry{Name: name, Path: full, Hidden: hidden, IsRepo: gitErr == nil})
		}
		sort.Slice(entries, func(i, j int) bool { return strings.ToLower(entries[i].Name) < strings.ToLower(entries[j].Name) })
		parent := filepath.Dir(path)
		if parent == path {
			parent = ""
		}
		return map[string]any{"path": path, "parent": parent, "entries": entries, "truncated": truncated, "places": places(home), "crumbs": crumbs(path)}, nil
	}))
	r.Post("/fs/check", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Path string `json:"path" validate:"required,max=1000"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		return checkPath(b.Path), nil
	}))
}

// pickNativeFolder opens the host OS folder picker. Relay runs locally, so the
// selected path can safely return to the browser through the authenticated API.
func pickNativeFolder(ctx context.Context) (string, error) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.CommandContext(ctx, "osascript", "-e", `POSIX path of (choose folder with prompt "Choose a project folder")`)
	case "windows":
		cmd = exec.CommandContext(ctx, "powershell", "-NoProfile", "-STA", "-Command", `$dialog = New-Object System.Windows.Forms.FolderBrowserDialog; if ($dialog.ShowDialog() -eq 'OK') { $dialog.SelectedPath }`)
	default:
		if path, err := exec.LookPath("zenity"); err == nil {
			cmd = exec.CommandContext(ctx, path, "--file-selection", "--directory", "--title=Choose a project folder")
		} else if path, err := exec.LookPath("kdialog"); err == nil {
			cmd = exec.CommandContext(ctx, path, "--getexistingdirectory", "", "Choose a project folder")
		} else {
			return "", fmt.Errorf("no native folder picker is available on this computer")
		}
	}
	out, err := cmd.Output()
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	path := strings.TrimSpace(string(out))
	if err != nil || path == "" {
		return "", fmt.Errorf("folder selection canceled")
	}
	return filepath.Clean(path), nil
}

// checkPath reports whether a path is usable as a project directory, with a reason when it is not.
func checkPath(raw string) map[string]any {
	path := strings.TrimSpace(raw)
	out := map[string]any{"path": path, "ok": false, "exists": false, "isDir": false, "readable": false, "writable": false, "isRepo": false, "reason": ""}
	if home, err := os.UserHomeDir(); err == nil && (path == "~" || strings.HasPrefix(path, "~/")) {
		path = filepath.Join(home, strings.TrimPrefix(path, "~"))
		out["path"] = path
	}
	if !filepath.IsAbs(path) {
		out["reason"] = "Enter the full path, starting with / (or ~)."
		return out
	}
	path = filepath.Clean(path)
	out["path"] = path
	info, err := os.Stat(path)
	if err != nil {
		out["reason"] = describeFSError(path, err)
		return out
	}
	out["exists"] = true
	if !info.IsDir() {
		out["reason"] = "That is a file. Choose a folder."
		return out
	}
	out["isDir"] = true
	if _, err := os.ReadDir(path); err != nil {
		out["reason"] = "Relay is not allowed to read this folder."
		return out
	}
	out["readable"] = true
	if f, err := os.CreateTemp(path, ".relay-write-check-*"); err == nil {
		name := f.Name()
		_ = f.Close()
		_ = os.Remove(name)
		out["writable"] = true
	}
	if _, err := os.Stat(filepath.Join(path, ".git")); err == nil {
		out["isRepo"] = true
	}
	if resolved, err := filepath.EvalSymlinks(path); err == nil {
		out["resolved"] = resolved
	}
	out["ok"] = true
	return out
}

func describeFSError(path string, err error) string {
	switch {
	case os.IsNotExist(err):
		return "The folder " + path + " does not exist (it may have been moved or deleted)."
	case os.IsPermission(err):
		return "Relay is not allowed to open " + path + "."
	}
	return "Could not open " + path + "."
}

func places(home string) []fsPlace {
	var out []fsPlace
	add := func(name, path string) {
		if st, err := os.Stat(path); err == nil && st.IsDir() {
			out = append(out, fsPlace{Name: name, Path: path})
		}
	}
	if home != "" {
		add("Home", home)
		for _, d := range []string{"Desktop", "Documents", "Downloads", "Projects", "Developer", "code"} {
			add(d, filepath.Join(home, d))
		}
	}
	switch runtime.GOOS {
	case "windows":
		for l := 'C'; l <= 'Z'; l++ {
			add(string(l)+":", string(l)+`:\`)
		}
	case "darwin":
		add("Volumes", "/Volumes")
		add("Computer", "/")
	default:
		add("Computer", "/")
		add("Mounts", "/mnt")
	}
	return out
}

func crumbs(path string) []fsPlace {
	var out []fsPlace
	cur := path
	for {
		name := filepath.Base(cur)
		parent := filepath.Dir(cur)
		if parent == cur {
			out = append([]fsPlace{{Name: cur, Path: cur}}, out...)
			break
		}
		out = append([]fsPlace{{Name: name, Path: cur}}, out...)
		cur = parent
	}
	return out
}
