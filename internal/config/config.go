// Package config resolves OS-appropriate directories and runtime configuration.
package config

import (
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
)

// Paths are the on-disk locations KubeLab uses.
type Paths struct {
	ConfigDir string // config.json
	DataDir   string // relay.db
	StateDir  string // lock file, runtime.json, logs
}

// ConfigFile is the JSON config file path.
func (p Paths) ConfigFile() string { return filepath.Join(p.ConfigDir, "config.json") }

// DBFile is the SQLite database path.
func (p Paths) DBFile() string { return filepath.Join(p.DataDir, "kubelab.db") }

// LockFile guards against duplicate backend instances.
func (p Paths) LockFile() string { return filepath.Join(p.StateDir, "kubelab.lock") }

// RuntimeFile describes the running instance (pid, address, CLI token).
func (p Paths) RuntimeFile() string { return filepath.Join(p.StateDir, "kubelab-runtime.json") }

// LogFile receives output of the background service.
func (p Paths) LogFile() string { return filepath.Join(p.StateDir, "kubelab.log") }

// ResolvePaths keeps KubeLab separate from Relay and supports an isolated data root.
func ResolvePaths() (Paths, error) {
	home := os.Getenv("KUBELAB_HOME")
	if home == "" {
		home = os.Getenv("RELAY_HOME") // legacy/test override
	}
	if home != "" {
		abs, err := filepath.Abs(home)
		if err != nil {
			return Paths{}, err
		}
		return Paths{ConfigDir: filepath.Join(abs, "config"), DataDir: filepath.Join(abs, "data"), StateDir: filepath.Join(abs, "state")}, nil
	}
	userHome, err := os.UserHomeDir()
	if err != nil {
		return Paths{}, err
	}
	switch runtime.GOOS {
	case "darwin":
		base := filepath.Join(userHome, "Library", "Application Support", "KubeLab")
		return Paths{ConfigDir: base, DataDir: base, StateDir: filepath.Join(userHome, "Library", "Caches", "KubeLab")}, nil
	case "windows":
		local := os.Getenv("LOCALAPPDATA")
		if local == "" {
			local = filepath.Join(userHome, "AppData", "Local")
		}
		roaming := os.Getenv("APPDATA")
		if roaming == "" {
			roaming = filepath.Join(userHome, "AppData", "Roaming")
		}
		return Paths{ConfigDir: filepath.Join(roaming, "KubeLab"), DataDir: filepath.Join(local, "KubeLab", "data"), StateDir: filepath.Join(local, "KubeLab", "state")}, nil
	default:
		xdg := func(env, fallback string) string {
			if v := os.Getenv(env); v != "" {
				return v
			}
			return filepath.Join(userHome, fallback)
		}
		return Paths{
			ConfigDir: filepath.Join(xdg("XDG_CONFIG_HOME", ".config"), "kubelab"),
			DataDir:   filepath.Join(xdg("XDG_DATA_HOME", ".local/share"), "kubelab"),
			StateDir:  filepath.Join(xdg("XDG_STATE_HOME", ".local/state"), "kubelab"),
		}, nil
	}
}

// EnsureDirs creates the directories with private permissions.
func (p Paths) EnsureDirs() error {
	for _, d := range []string{p.ConfigDir, p.DataDir, p.StateDir} {
		if err := os.MkdirAll(d, 0o700); err != nil {
			return fmt.Errorf("create %s: %w", d, err)
		}
	}
	return nil
}

// Config is the persisted configuration (config.json) merged with environment overrides.
type Config struct {
	// Addr is the listen address. It must be loopback unless AllowNonLoopback is set.
	Addr string `json:"addr"`
	// IdleShutdownMinutes stops the service after this long with no clients and no running executions. 0 disables.
	IdleShutdownMinutes int `json:"idleShutdownMinutes"`
	// AllowedOrigins are extra browser origins allowed to make state-changing requests.
	AllowedOrigins []string `json:"allowedOrigins"`
	// CookieSecure: "auto" (Secure when served over TLS), "always" or "never".
	CookieSecure string `json:"cookieSecure"`
	// SessionDays is the absolute session lifetime.
	SessionDays int `json:"sessionDays"`
	// AllowNonLoopback permits binding to a non-loopback address. Off by default.
	AllowNonLoopback bool `json:"allowNonLoopback"`
	// Dev enables development-only behaviour (demo controls default on).
	Dev bool `json:"dev"`
}

// Default returns the built-in defaults.
func Default() Config {
	return Config{Addr: "127.0.0.1:4402", IdleShutdownMinutes: 0, CookieSecure: "auto", SessionDays: 14}
}

// Load reads config.json (if present) and applies RELAY_* environment overrides.
func Load(p Paths) (Config, error) {
	c := Default()
	data, err := os.ReadFile(p.ConfigFile())
	switch {
	case err == nil:
		if err := json.Unmarshal(data, &c); err != nil {
			return c, fmt.Errorf("parse %s: %w", p.ConfigFile(), err)
		}
	case !errors.Is(err, os.ErrNotExist):
		return c, err
	}
	if v := os.Getenv("RELAY_ADDR"); v != "" {
		c.Addr = v
	}
	if v := os.Getenv("RELAY_IDLE_SHUTDOWN_MINUTES"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 0 {
			return c, fmt.Errorf("RELAY_IDLE_SHUTDOWN_MINUTES must be a non-negative integer")
		}
		c.IdleShutdownMinutes = n
	}
	if v := os.Getenv("RELAY_ALLOWED_ORIGINS"); v != "" {
		c.AllowedOrigins = strings.Split(v, ",")
	}
	if v := os.Getenv("RELAY_COOKIE_SECURE"); v != "" {
		c.CookieSecure = v
	}
	if v := os.Getenv("RELAY_ALLOW_NON_LOOPBACK"); v == "1" || v == "true" {
		c.AllowNonLoopback = true
	}
	if v := os.Getenv("RELAY_DEV"); v == "1" || v == "true" {
		c.Dev = true
	}
	return c, c.Validate()
}

// Save writes config.json.
func Save(p Paths, c Config) error {
	data, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(p.ConfigFile(), append(data, '\n'), 0o600)
}

// Validate checks the configuration, enforcing the loopback-only default.
func (c Config) Validate() error {
	host, _, err := net.SplitHostPort(c.Addr)
	if err != nil {
		return fmt.Errorf("invalid addr %q: %w", c.Addr, err)
	}
	if !c.AllowNonLoopback && !IsLoopbackHost(host) {
		return fmt.Errorf("addr %q is not a loopback address; Relay only binds to loopback unless allowNonLoopback is set", c.Addr)
	}
	switch c.CookieSecure {
	case "auto", "always", "never":
	default:
		return fmt.Errorf("cookieSecure must be auto, always or never")
	}
	if c.SessionDays < 1 {
		return fmt.Errorf("sessionDays must be at least 1")
	}
	return nil
}

// IsLoopbackHost reports whether host is localhost or a loopback IP.
func IsLoopbackHost(host string) bool {
	host = strings.Trim(host, "[]")
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

// BaseURL is the browser URL for the configured address.
func (c Config) BaseURL() string {
	host, port, _ := net.SplitHostPort(c.Addr)
	if host == "" || host == "0.0.0.0" || host == "::" {
		host = "127.0.0.1"
	}
	return "http://" + net.JoinHostPort(host, port)
}
