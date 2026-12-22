package service_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"path/filepath"
	"testing"
	"time"

	"github.com/psylog/relay/internal/config"
	"github.com/psylog/relay/internal/service"
)

func freeAddr(t *testing.T) string {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	return l.Addr().String()
}

func start(t *testing.T, p config.Paths, addr string) (stop func() error) {
	t.Helper()
	cfg := config.Default()
	cfg.Addr = addr
	ctx, cancel := context.WithCancel(context.Background())
	errc := make(chan error, 1)
	go func() {
		errc <- service.Run(ctx, service.Options{Paths: p, Config: cfg, Log: slog.New(slog.NewTextHandler(io.Discard, nil)), MockPace: 0.01})
	}()
	if _, err := service.WaitHealthy(p, 10*time.Second); err != nil {
		cancel()
		t.Fatalf("not healthy: %v (run err %v)", err, <-errc)
	}
	return func() error { cancel(); return <-errc }
}

func TestSingleInstanceAndRestartPersistence(t *testing.T) {
	home := t.TempDir()
	p := config.Paths{ConfigDir: filepath.Join(home, "c"), DataDir: filepath.Join(home, "d"), StateDir: filepath.Join(home, "s")}
	addr := freeAddr(t)
	stop := start(t, p, addr)

	// A second instance must be refused while the first holds the lock.
	cfg := config.Default()
	cfg.Addr = freeAddr(t)
	err := service.Run(context.Background(), service.Options{Paths: p, Config: cfg, Log: slog.New(slog.NewTextHandler(io.Discard, nil))})
	if !errors.Is(err, service.ErrAlreadyRunning) {
		t.Fatalf("second instance: %v", err)
	}

	// Create an account over HTTP.
	rt, _ := service.ReadRuntime(p)
	hc := &http.Client{}
	body, _ := json.Marshal(map[string]any{"name": "O", "email": "o@example.com", "password": "correct horse battery", "workspaceName": "Persist Co"})
	req, _ := http.NewRequest("POST", rt.URL+"/api/auth/setup", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", rt.URL)
	resp, err := hc.Do(req)
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("setup: %v %v", err, resp)
	}
	resp.Body.Close()

	// Graceful stop removes runtime.json and releases the lock.
	if err := stop(); err != nil {
		t.Fatalf("stop: %v", err)
	}
	if _, ok := service.Running(p); ok {
		t.Fatal("still running after stop")
	}

	// Restart: data persisted.
	stop = start(t, p, freeAddr(t))
	defer stop()
	rt, _ = service.ReadRuntime(p)
	resp, err = hc.Get(rt.URL + "/api/auth/status")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var st map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&st)
	if st["setupRequired"] != false {
		t.Fatalf("account lost after restart: %v", st)
	}
}
