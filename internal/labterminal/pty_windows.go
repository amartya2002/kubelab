//go:build windows

package labterminal

import (
	"errors"
	"io"
	"os"
	"os/exec"
)

func startPTY(_ *exec.Cmd, _ Size) (*os.File, error) {
	return nil, errors.New("interactive lab terminals are not supported on Windows hosts yet")
}

func resizePTY(_ io.ReadWriteCloser, _ Size) error {
	return errors.New("terminal resize is not supported on Windows hosts")
}
