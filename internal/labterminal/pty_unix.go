//go:build !windows

package labterminal

import (
	"fmt"
	"io"
	"os"
	"os/exec"

	"github.com/creack/pty/v2"
)

func startPTY(cmd *exec.Cmd, size Size) (*os.File, error) {
	return pty.StartWithSize(cmd, &pty.Winsize{Cols: size.Cols, Rows: size.Rows})
}

func resizePTY(file io.ReadWriteCloser, size Size) error {
	terminal, ok := file.(*os.File)
	if !ok {
		return fmt.Errorf("terminal resize is unsupported")
	}
	return pty.Setsize(terminal, &pty.Winsize{Cols: size.Cols, Rows: size.Rows})
}
