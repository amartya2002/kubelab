package api

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
)

func (s *Server) mountLabs(r chi.Router) {
	r.Get("/labs", s.get(func(c *Ctx) (any, error) {
		limit, offset := c.Page()
		rows, err := c.Q().ListLabSessions(c.R.Context(), store.ListLabSessionsParams{WorkspaceID: c.WID(), Limit: limit, Offset: offset})
		return map[string]any{"items": rows}, err
	}))
	r.Post("/labs", s.post(s.createLab))
	r.Post("/labs/{id}/initialize", s.post(s.initializeLab))
	r.Get("/labs/{id}", s.get(func(c *Ctx) (any, error) {
		row, err := c.Q().GetLabSession(c.R.Context(), store.GetLabSessionParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, notFoundIf(err, "Lab session")
		}
		return map[string]any{"lab": row}, nil
	}))
	r.Get("/labs/{id}/resources", s.get(s.labResources))
	r.Get("/labs/{id}/terminal", s.labTerminal)
	r.Delete("/labs/{id}", s.act(s.cleanupLab))
}

func (s *Server) labResources(c *Ctx) (any, error) {
	row, err := c.Q().GetLabSession(c.R.Context(), store.GetLabSessionParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, notFoundIf(err, "Lab session")
	}
	if row.Status == "TERMINATED" || row.ClusterConnectionID == nil || *row.ClusterConnectionID == "" {
		return nil, apperr.Conflict("This lab session no longer has an inspectable namespace.")
	}
	cluster, err := c.Q().GetClusterConnection(c.R.Context(), store.GetClusterConnectionParams{WorkspaceID: c.WID(), ID: *row.ClusterConnectionID})
	if err != nil {
		return nil, notFoundIf(err, "Cluster connection")
	}
	if cluster.ProviderID != "kind" || cluster.SafetyClass != "disposable" {
		return nil, apperr.Forbidden("Lab resource inspection is limited to KubeLab-managed disposable Kind clusters.")
	}
	ctx, cancel := context.WithTimeout(c.R.Context(), 10*time.Second)
	defer cancel()
	items, err := s.Kind.ListLabResources(ctx, cluster.ContextName, row.Namespace)
	if err != nil {
		return nil, apperr.New(503, "LAB_RESOURCE_LIST_FAILED", err.Error())
	}
	return map[string]any{"namespace": row.Namespace, "items": items}, nil
}

func (s *Server) initializeLab(c *Ctx) (any, error) {
	args := store.GetLabSessionParams{WorkspaceID: c.WID(), ID: c.Param("id")}
	row, err := c.Q().GetLabSession(c.R.Context(), args)
	if err != nil {
		return nil, notFoundIf(err, "Lab session")
	}
	if row.SetupAppliedAt != nil {
		return map[string]any{"lab": row, "alreadyInitialized": true}, nil
	}
	if row.Status != "CREATED" && row.Status != "FAILED" {
		return nil, apperr.Conflict("This lab session cannot be initialized in its current state.")
	}
	question, err := c.Q().GetQuestion(c.R.Context(), store.GetQuestionParams{WorkspaceID: c.WID(), ID: row.QuestionID})
	if err != nil {
		return nil, notFoundIf(err, "Question")
	}
	var pkg struct {
		Setup struct {
			Manifests []struct {
				Content string `json:"content"`
			} `json:"manifests"`
		} `json:"setup"`
	}
	if err := json.Unmarshal(question.Package, &pkg); err != nil {
		return nil, apperr.Invalid("The saved question package is malformed.")
	}
	manifests := make([]string, 0, len(pkg.Setup.Manifests))
	for _, manifest := range pkg.Setup.Manifests {
		manifests = append(manifests, manifest.Content)
	}
	if len(manifests) == 0 {
		return nil, apperr.Invalid("This question does not include setup.manifests yet, so it cannot initialize a live lab.")
	}
	if row.ClusterConnectionID == nil || *row.ClusterConnectionID == "" {
		return nil, apperr.Invalid("Lab has no cluster connection")
	}
	cluster, err := c.Q().GetClusterConnection(c.R.Context(), store.GetClusterConnectionParams{WorkspaceID: c.WID(), ID: *row.ClusterConnectionID})
	if err != nil {
		return nil, notFoundIf(err, "Cluster connection")
	}
	if cluster.ProviderID != "kind" || cluster.SafetyClass != "disposable" {
		return nil, apperr.Forbidden("Live lab setup is currently limited to KubeLab-managed disposable Kind clusters.")
	}
	row, err = c.S.DB.W.BeginLabInitialization(c.R.Context(), store.BeginLabInitializationParams{WorkspaceID: c.WID(), ID: row.ID})
	if errors.Is(err, sql.ErrNoRows) {
		return nil, apperr.Conflict("Another request changed this lab session. Refresh and retry.")
	}
	if err != nil {
		return nil, err
	}
	setupCtx, cancel := context.WithTimeout(c.R.Context(), 2*time.Minute)
	defer cancel()
	if err := s.Kind.ApplyLabManifests(setupCtx, cluster.ContextName, row.Namespace, row.ID, manifests); err != nil {
		_, _ = c.S.DB.W.UpdateLabSessionStatus(c.R.Context(), store.UpdateLabSessionStatusParams{Status: "FAILED", WorkspaceID: c.WID(), ID: row.ID})
		return nil, apperr.New(422, "LAB_SETUP_FAILED", err.Error())
	}
	row, err = c.S.DB.W.MarkLabSetupApplied(c.R.Context(), store.MarkLabSetupAppliedParams{WorkspaceID: c.WID(), ID: row.ID})
	return map[string]any{"lab": row}, err
}

func (s *Server) cleanupLab(c *Ctx) (any, error) {
	row, err := c.Q().GetLabSession(c.R.Context(), store.GetLabSessionParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, notFoundIf(err, "Lab session")
	}
	if row.ClusterConnectionID == nil || *row.ClusterConnectionID == "" {
		return nil, apperr.Invalid("Lab has no cluster connection")
	}
	cluster, err := c.Q().GetClusterConnection(c.R.Context(), store.GetClusterConnectionParams{WorkspaceID: c.WID(), ID: *row.ClusterConnectionID})
	if err != nil {
		return nil, notFoundIf(err, "Cluster connection")
	}
	c.S.terminalMu.Lock()
	if c.S.terminals[row.ID] > 0 {
		c.S.terminalMu.Unlock()
		return nil, apperr.Conflict("Close the active terminal before cleaning up this lab.")
	}
	if _, err = c.S.DB.W.UpdateLabSessionStatus(c.R.Context(), store.UpdateLabSessionStatusParams{Status: "CLEANING_UP", WorkspaceID: c.WID(), ID: row.ID}); err != nil {
		c.S.terminalMu.Unlock()
		return nil, err
	}
	c.S.terminalMu.Unlock()
	if err = s.Kind.DeleteNamespace(c.R.Context(), cluster.ContextName, row.Namespace); err != nil {
		_, _ = c.S.DB.W.UpdateLabSessionStatus(c.R.Context(), store.UpdateLabSessionStatusParams{Status: "FAILED", WorkspaceID: c.WID(), ID: row.ID})
		return nil, apperr.New(503, "LAB_CLEANUP_FAILED", err.Error())
	}
	row, err = c.S.DB.W.UpdateLabSessionStatus(c.R.Context(), store.UpdateLabSessionStatusParams{Status: "TERMINATED", WorkspaceID: c.WID(), ID: row.ID})
	return map[string]any{"lab": row}, err
}

func (s *Server) createLab(c *Ctx) (any, error) {
	var body struct {
		QuestionID          string `json:"questionId" validate:"required"`
		ClusterConnectionID string `json:"clusterConnectionId" validate:"required"`
	}
	if err := c.Bind(&body); err != nil {
		return nil, err
	}
	question, err := c.Q().GetQuestion(c.R.Context(), store.GetQuestionParams{WorkspaceID: c.WID(), ID: body.QuestionID})
	if err != nil {
		return nil, notFoundIf(err, "Question")
	}
	cluster, err := c.Q().GetClusterConnection(c.R.Context(), store.GetClusterConnectionParams{WorkspaceID: c.WID(), ID: body.ClusterConnectionID})
	if err != nil {
		return nil, notFoundIf(err, "Cluster connection")
	}
	if cluster.SafetyClass == "production" || cluster.SafetyClass == "restricted" || cluster.SafetyClass == "read_only" {
		return nil, apperr.Forbidden("This cluster is not eligible for a disposable lab session.")
	}
	sessionID := ids.New("lab")
	namespace := "kl-" + strings.TrimPrefix(sessionID, "lab_")
	row, err := c.S.DB.W.CreateLabSessionOnActiveCluster(c.R.Context(), store.CreateLabSessionOnActiveClusterParams{
		ID: sessionID, WorkspaceID: c.WID(), QuestionID: question.ID, ClusterConnectionID: &cluster.ID,
		Namespace: namespace, Status: "INITIALIZING", CreatedBy: c.P.User.ID, WorkspaceID_2: c.WID(), ID_2: cluster.ID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return nil, apperr.Conflict("This cluster is being deleted and cannot start a new lab.")
	}
	if err != nil {
		return nil, err
	}
	if err := s.Kind.CreateNamespace(c.R.Context(), cluster.ContextName, namespace, sessionID); err != nil {
		_, _ = c.S.DB.W.UpdateLabSessionStatus(c.R.Context(), store.UpdateLabSessionStatusParams{Status: "FAILED", WorkspaceID: c.WID(), ID: row.ID})
		return nil, apperr.New(503, "LAB_INITIALIZATION_FAILED", err.Error())
	}
	// Creating an owned namespace only creates the sandbox boundary; the question setup and
	// health checks have not run yet, so do not report the session as READY.
	row, err = c.S.DB.W.UpdateLabSessionStatus(c.R.Context(), store.UpdateLabSessionStatusParams{Status: "CREATED", WorkspaceID: c.WID(), ID: row.ID})
	if err != nil {
		return nil, err
	}
	return map[string]any{"lab": row, "question": question.Title, "cluster": safeCluster(cluster)}, nil
}
