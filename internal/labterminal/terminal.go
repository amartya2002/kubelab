// Package labterminal starts a real interactive shell inside a selected lab container.
package labterminal

import (
	"context"
	"fmt"
	"io"
	"os"
	"os/exec"
	"regexp"
	"sync"
)

var (
	contextPattern   = regexp.MustCompile(`^kind-[a-z0-9][a-z0-9.-]{0,62}$`)
	namespacePattern = regexp.MustCompile(`^[a-z0-9][a-z0-9.-]{0,62}$`)
	podPattern       = regexp.MustCompile(`^[a-z0-9][a-z0-9.-]{0,252}$`)
	containerPattern = regexp.MustCompile(`^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$`)
)

type Size struct {
	Cols uint16
	Rows uint16
}

type Process interface {
	io.ReadWriteCloser
	Resize(Size) error
	Wait() error
}

type Starter interface {
	Start(context.Context, string, string, string, string, Size) (Process, error)
}

type kubectlStarter struct{}

func NewKubectlStarter() Starter { return kubectlStarter{} }

func ValidateTarget(kubeContext, namespace, pod, container string, size Size) error {
	if !contextPattern.MatchString(kubeContext) || !namespacePattern.MatchString(namespace) || !podPattern.MatchString(pod) {
		return fmt.Errorf("invalid lab terminal target")
	}
	if container != "" && !containerPattern.MatchString(container) {
		return fmt.Errorf("invalid container name")
	}
	if size.Cols < 2 || size.Cols > 1000 || size.Rows < 2 || size.Rows > 500 {
		return fmt.Errorf("invalid terminal dimensions")
	}
	return nil
}

func (kubectlStarter) Start(ctx context.Context, kubeContext, namespace, pod, container string, size Size) (Process, error) {
	if err := ValidateTarget(kubeContext, namespace, pod, container, size); err != nil {
		return nil, err
	}
	kubectl, err := exec.LookPath("kubectl")
	if err != nil {
		return nil, fmt.Errorf("kubectl is not installed: %w", err)
	}
	args := []string{"--context", kubeContext, "--namespace", namespace, "exec", "--stdin", "--tty", pod}
	if container != "" {
		args = append(args, "--container", container)
	}
	args = append(args, "--", "/bin/sh")
	cmd := exec.CommandContext(ctx, kubectl, args...)
	cmd.Env = append(os.Environ(), "TERM=xterm-256color")
	file, err := startPTY(cmd, size)
	if err != nil {
		return nil, fmt.Errorf("start kubectl exec terminal: %w", err)
	}
	return &kubectlPTY{cmd: cmd, file: file}, nil
}

type kubectlPTY struct {
	cmd     *exec.Cmd
	file    io.ReadWriteCloser
	wait    sync.Once
	waitErr error
}

func (p *kubectlPTY) Read(data []byte) (int, error)  { return p.file.Read(data) }
func (p *kubectlPTY) Write(data []byte) (int, error) { return p.file.Write(data) }
func (p *kubectlPTY) Close() error {
	err := p.file.Close()
	if p.cmd.Process != nil {
		_ = p.cmd.Process.Kill()
	}
	return err
}
func (p *kubectlPTY) Wait() error {
	p.wait.Do(func() {
		p.waitErr = p.cmd.Wait()
		_ = p.file.Close()
	})
	return p.waitErr
}
func (p *kubectlPTY) Resize(size Size) error { return resizePTY(p.file, size) }
