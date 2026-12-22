// Package service owns the backend process lifecycle: single-instance lock, runtime discovery file,
// graceful shutdown and idle shutdown.
package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/gofrs/flock"

	"github.com/psylog/relay/internal/api"
	"github.com/psylog/relay/internal/auth"
	"github.com/psylog/relay/internal/config"
	"github.com/psylog/relay/internal/db"
	"github.com/psylog/relay/internal/demo"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/orchestrator"
	"github.com/psylog/relay/internal/store"
	"github.com/psylog/relay/internal/webui"
)

// Runtime describes a running instance. It is written to runtime.json (mode 0600) while the service runs.
type Runtime struct {
	PID       int    `json:"pid"`
	Addr      string `json:"addr"`
	URL       string `json:"url"`
	Token     string `json:"token"`
	StartedAt string `json:"startedAt"`
	Version   string `json:"version"`
}

// ErrAlreadyRunning is returned when another instance holds the lock.
var ErrAlreadyRunning = errors.New("relay is already running")

// ReadRuntime loads runtime.json.
func ReadRuntime(p config.Paths) (Runtime, error) {
	var rt Runtime
	b, err := os.ReadFile(p.RuntimeFile())
	if err != nil {
		return rt, err
	}
	return rt, json.Unmarshal(b, &rt)
}

// Healthy reports whether rt answers its health endpoint.
func Healthy(rt Runtime) bool {
	c := http.Client{Timeout: 1500 * time.Millisecond}
	resp, err := c.Get(rt.URL + "/api/healthz")
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	return resp.StatusCode == 200
}

// Running returns the live runtime, if any.
func Running(p config.Paths) (Runtime, bool) {
	rt, err := ReadRuntime(p)
	if err != nil || !Healthy(rt) {
		return Runtime{}, false
	}
	return rt, true
}

// Options tune Run.
type Options struct {
	Paths  config.Paths
	Config config.Config
	Log    *slog.Logger
	// MockPace scales mock executor delays (tests); 0 means 1.
	MockPace float64
}

// Run starts the backend and blocks until it shuts down.
func Run(ctx context.Context, o Options) error {
	if err := o.Paths.EnsureDirs(); err != nil {
		return err
	}
	if err := o.Config.Validate(); err != nil {
		return err
	}
	lock := flock.New(o.Paths.LockFile())
	ok, err := lock.TryLock()
	if err != nil {
		return fmt.Errorf("lock %s: %w", o.Paths.LockFile(), err)
	}
	if !ok {
		if rt, err := ReadRuntime(o.Paths); err == nil {
			return fmt.Errorf("%w (pid %d at %s)", ErrAlreadyRunning, rt.PID, rt.URL)
		}
		return ErrAlreadyRunning
	}
	defer func() { _ = lock.Unlock() }()
	log := o.Log

	d, err := db.Open(ctx, o.Paths.DBFile())
	if err != nil {
		return err
	}
	defer d.Close()

	token, err := auth.RandomToken(32)
	if err != nil {
		return err
	}
	bus := events.NewBus(d, log)
	mock := executor.NewMockExecutor()
	if o.MockPace > 0 {
		mock.Pace = o.MockPace
	}
	mock.PaceFn = func() float64 { // the simulated speed is a live app setting
		var st struct {
			MockSpeed string `json:"mockSpeed"`
		}
		if row, err := d.R.GetSetting(context.Background(), "app"); err == nil {
			_ = json.Unmarshal(row.Value, &st)
		}
		switch st.MockSpeed {
		case "slow":
			return 2
		case "fast":
			return 0.3
		}
		return 1
	}
	executor.WarmCatalog()
	processes := executor.NewProcessRegistry()
	registry := executor.NewRegistry(mock, processes)
	runner := orchestrator.New(d, bus, registry, log)
	if err := runner.Recover(ctx); err != nil {
		return fmt.Errorf("recover: %w", err)
	}
	authSvc := auth.NewService(d, o.Config.SessionDays, token)
	seeder := &demo.Seeder{DB: d, Bus: bus, Auth: authSvc, DataDir: o.Paths.DataDir}
	seeder.StopWorkspace = func(ctx context.Context, wid string) {
		execs, _ := d.R.ListActiveExecutions(ctx, wid)
		for _, e := range execs {
			_ = runner.Cancel(ctx, wid, e.ID)
		}
		for i := 0; i < 50 && runner.ActiveCount() > 0; i++ {
			time.Sleep(50 * time.Millisecond)
		}
	}

	ln, err := net.Listen("tcp", o.Config.Addr)
	if err != nil {
		return fmt.Errorf("listen on %s: %w", o.Config.Addr, err)
	}
	stop := make(chan struct{}, 1)
	requestStop := func() {
		select {
		case stop <- struct{}{}:
		default:
		}
	}
	srv := api.New(api.Deps{Config: o.Config, DB: d, Bus: bus, Auth: authSvc, Runner: runner, Processes: processes, Demo: seeder, Log: log, UI: webui.FS(), Shutdown: requestStop, Started: time.Now()})
	if err := srv.EnsureDevAccounts(context.Background()); err != nil {
		return fmt.Errorf("dev accounts: %w", err)
	}
	httpSrv := &http.Server{Handler: srv.Handler(), ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 2 * time.Minute}

	rt := Runtime{PID: os.Getpid(), Addr: ln.Addr().String(), URL: "http://" + ln.Addr().String(), Token: token, StartedAt: time.Now().UTC().Format(time.RFC3339), Version: api.Version}
	if err := writeRuntime(o.Paths, rt); err != nil {
		return err
	}
	defer os.Remove(o.Paths.RuntimeFile())

	errc := make(chan error, 1)
	go func() {
		if err := httpSrv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errc <- err
		}
	}()
	log.Info("relay started", "url", rt.URL, "pid", rt.PID, "db", o.Paths.DBFile())

	sigs := make(chan os.Signal, 1)
	signal.Notify(sigs, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(sigs)
	idle := time.NewTicker(30 * time.Second)
	defer idle.Stop()
	cleanup := time.NewTicker(time.Hour)
	defer cleanup.Stop()

loop:
	for {
		select {
		case <-ctx.Done():
			break loop
		case s := <-sigs:
			log.Info("signal received", "signal", s.String())
			break loop
		case <-stop:
			log.Info("shutdown requested")
			break loop
		case err := <-errc:
			return err
		case <-cleanup.C:
			_ = authSvc.Cleanup(ctx)
			if n, err := runner.CleanupTemporary(ctx, time.Now().UTC().Format(time.RFC3339)); err == nil && n > 0 {
				log.Info("removed expired temporary conversations", "count", n)
			}
		case <-idle.C:
			minutes := srv.Settings(ctx).IdleShutdownMinutes
			if minutes > 0 && bus.Hub.Count() == 0 && runner.ActiveCount() == 0 && time.Since(srv.LastActivity()) > time.Duration(minutes)*time.Minute {
				log.Info("idle shutdown", "minutes", minutes)
				break loop
			}
		}
	}

	// Graceful shutdown: close sockets, stop accepting, let executions record their outcome, close the DB (deferred).
	srv.Close()
	sctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = httpSrv.Shutdown(sctx)
	_ = executor.CloseSessions(sctx, registry)
	runner.Shutdown(sctx)
	log.Info("relay stopped")
	return nil
}

func writeRuntime(p config.Paths, rt Runtime) error {
	b, err := json.MarshalIndent(rt, "", "  ")
	if err != nil {
		return err
	}
	tmp := p.RuntimeFile() + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, p.RuntimeFile())
}

// WaitStopped waits until the instance's lock is free.
func WaitStopped(p config.Paths, timeout time.Duration) bool {
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		l := flock.New(p.LockFile())
		if ok, _ := l.TryLock(); ok {
			_ = l.Unlock()
			return true
		}
		time.Sleep(100 * time.Millisecond)
	}
	return false
}

// WaitHealthy waits for the service to answer after a daemon start.
func WaitHealthy(p config.Paths, timeout time.Duration) (Runtime, error) {
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		if rt, ok := Running(p); ok {
			return rt, nil
		}
		time.Sleep(100 * time.Millisecond)
	}
	return Runtime{}, fmt.Errorf("relay did not become healthy within %s (see %s)", timeout, p.LogFile())
}

// EnsureRunning returns the running instance, starting a background one if needed.
func EnsureRunning(p config.Paths, start func() error) (Runtime, error) {
	if rt, ok := Running(p); ok {
		return rt, nil
	}
	if err := start(); err != nil {
		return Runtime{}, err
	}
	return WaitHealthy(p, 15*time.Second)
}

// OpenDB opens the database without starting the service (init, doctor).
func OpenDB(ctx context.Context, p config.Paths) (*db.DB, error) { return db.Open(ctx, p.DBFile()) }

var _ = strconv.Itoa
var _ store.User
