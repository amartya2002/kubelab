package service

import (
	"fmt"
	"os"
	"os/exec"

	"github.com/psylog/relay/internal/config"
)

// SpawnDaemon starts `relay serve` as a detached background process logging to the state directory.
func SpawnDaemon(p config.Paths) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	if err := p.EnsureDirs(); err != nil {
		return err
	}
	logf, err := os.OpenFile(p.LogFile(), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	defer logf.Close()
	cmd := exec.Command(exe, "serve")
	cmd.Stdout, cmd.Stderr = logf, logf
	cmd.Env = os.Environ()
	detach(cmd)
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("start background service: %w", err)
	}
	return cmd.Process.Release()
}
