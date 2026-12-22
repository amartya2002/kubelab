package api

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/labterminal"
	"github.com/psylog/relay/internal/store"
)

const maxTerminalsPerLab = 5

func (s *Server) labTerminal(w http.ResponseWriter, r *http.Request) {
	c := &Ctx{W: w, R: r, P: principalOf(r), S: s}
	c.WS, _ = r.Context().Value(keyWorkspace).(*store.Workspace)
	if !s.originAllowed(r) {
		s.fail(w, r, apperr.Forbidden("Cross-origin WebSocket blocked."))
		return
	}
	row, err := c.Q().GetLabSession(r.Context(), store.GetLabSessionParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		s.fail(w, r, notFoundIf(err, "Lab session"))
		return
	}
	if row.Status == "TERMINATED" || row.Status == "CLEANING_UP" || row.ClusterConnectionID == nil || *row.ClusterConnectionID == "" {
		s.fail(w, r, apperr.Conflict("This lab has no active namespace for a terminal."))
		return
	}
	cluster, err := c.Q().GetClusterConnection(r.Context(), store.GetClusterConnectionParams{WorkspaceID: c.WID(), ID: *row.ClusterConnectionID})
	if err != nil {
		s.fail(w, r, notFoundIf(err, "Cluster connection"))
		return
	}
	if cluster.ProviderID != "kind" || cluster.SafetyClass != "disposable" {
		s.fail(w, r, apperr.Forbidden("Interactive terminals are limited to KubeLab-managed disposable Kind clusters."))
		return
	}
	size := labterminal.Size{Cols: uint16(queryDimension(r, "cols", 80, 2, 1000)), Rows: uint16(queryDimension(r, "rows", 24, 2, 500))}
	pod := strings.TrimSpace(r.URL.Query().Get("pod"))
	container := strings.TrimSpace(r.URL.Query().Get("container"))
	if err := labterminal.ValidateTarget(cluster.ContextName, row.Namespace, pod, container, size); err != nil {
		s.fail(w, r, apperr.Invalid(err.Error()))
		return
	}
	acquired, err := s.acquireLabTerminal(r.Context(), c.WID(), row.ID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if !acquired {
		s.fail(w, r, apperr.Conflict("This lab already has the maximum number of active terminals."))
		return
	}
	defer s.releaseLabTerminal(row.ID)

	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	process, err := s.Terminal.Start(ctx, cluster.ContextName, row.Namespace, pod, container, size)
	if err != nil {
		s.fail(w, r, apperr.New(503, "LAB_TERMINAL_START_FAILED", err.Error()))
		return
	}
	defer func() {
		_ = process.Close()
		_ = process.Wait()
	}()
	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{InsecureSkipVerify: true}) // origin checked above
	if err != nil {
		return
	}
	defer conn.CloseNow()
	conn.SetReadLimit(64 << 10)
	var closeOnce sync.Once
	closeConn := func(code websocket.StatusCode, reason string) { closeOnce.Do(func() { _ = conn.Close(code, reason) }) }
	if err := writeTerminalFrame(ctx, conn, websocket.MessageText, []byte(`{"type":"connected"}`)); err != nil {
		return
	}

	go func() {
		buf := make([]byte, 16<<10)
		for {
			n, readErr := process.Read(buf)
			if n > 0 {
				if err := writeTerminalFrame(ctx, conn, websocket.MessageBinary, buf[:n]); err != nil {
					closeConn(websocket.StatusNormalClosure, "terminal disconnected")
					return
				}
			}
			if readErr != nil {
				if !errors.Is(readErr, io.EOF) && ctx.Err() == nil {
					closeConn(websocket.StatusInternalError, "terminal process ended")
				} else {
					closeConn(websocket.StatusNormalClosure, "terminal process ended")
				}
				return
			}
		}
	}()
	go func() {
		_ = process.Wait()
		closeConn(websocket.StatusNormalClosure, "terminal process ended")
	}()
	go func() {
		select {
		case <-s.closing:
			cancel()
			closeConn(websocket.StatusGoingAway, "server shutting down")
		case <-ctx.Done():
		}
	}()

	for {
		messageType, data, readErr := conn.Read(ctx)
		if readErr != nil {
			return
		}
		if messageType == websocket.MessageText {
			var resize struct {
				Type string `json:"type"`
				Cols int    `json:"cols"`
				Rows int    `json:"rows"`
			}
			if json.Unmarshal(data, &resize) == nil && resize.Type == "resize" {
				if resize.Cols < 2 || resize.Cols > 1000 || resize.Rows < 2 || resize.Rows > 500 {
					continue
				}
				_ = process.Resize(labterminal.Size{Cols: uint16(resize.Cols), Rows: uint16(resize.Rows)})
				continue
			}
		}
		if _, err := process.Write(data); err != nil {
			return
		}
	}
}

func queryDimension(r *http.Request, key string, fallback, minValue, maxValue int) int {
	n, err := strconv.Atoi(r.URL.Query().Get(key))
	if err != nil || n < minValue || n > maxValue {
		return fallback
	}
	return n
}

func writeTerminalFrame(ctx context.Context, conn *websocket.Conn, typ websocket.MessageType, data []byte) error {
	writeCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	return conn.Write(writeCtx, typ, data)
}

func (s *Server) acquireLabTerminal(ctx context.Context, workspaceID, labID string) (bool, error) {
	s.terminalMu.Lock()
	defer s.terminalMu.Unlock()
	if s.terminals[labID] >= maxTerminalsPerLab {
		return false, nil
	}
	row, err := s.DB.R.GetLabSession(ctx, store.GetLabSessionParams{WorkspaceID: workspaceID, ID: labID})
	if err != nil {
		return false, notFoundIf(err, "Lab session")
	}
	if row.Status != "CREATED" && row.Status != "FAILED" {
		return false, apperr.Conflict("This lab is not available for a terminal in its current state.")
	}
	s.terminals[labID]++
	return true, nil
}

func (s *Server) releaseLabTerminal(labID string) {
	s.terminalMu.Lock()
	defer s.terminalMu.Unlock()
	if s.terminals[labID] <= 1 {
		delete(s.terminals, labID)
		return
	}
	s.terminals[labID]--
}

func (s *Server) hasLabTerminal(labID string) bool {
	s.terminalMu.Lock()
	defer s.terminalMu.Unlock()
	return s.terminals[labID] > 0
}
