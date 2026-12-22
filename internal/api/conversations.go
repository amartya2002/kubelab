package api

import (
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/orchestrator"
	"github.com/psylog/relay/internal/store"
)

func scenarioList() any { return orchestrator.Scenarios() }

func checkExecConfig(provider, model, effort string) error {
	if provider == "" {
		if model != "" || effort != "" && false {
			return apperr.Field("provider", "is required when a model is set")
		}
		return nil
	}
	_, _, _, err := normalizeProvider(provider, model, "")
	return err
}

func (s *Server) mountConversations(r chi.Router) {
	r.Get("/conversations", s.get(func(c *Ctx) (any, error) {
		limit, offset := c.Page()
		inc := int64(0)
		if c.Query("includeArchived") == "true" {
			inc = 1
		}
		q, kind := c.Query("q"), c.Query("kind") // temporary conversations are listed only when asked for
		rows, err := c.Q().ListConversations(c.R.Context(), store.ListConversationsParams{WorkspaceID: c.WID(), ProjectID: c.Query("projectId"), IncludeArchived: inc, Kind: kind, Q: q, Lim: limit, Off: offset})
		if err != nil {
			return nil, err
		}
		total, err := c.Q().CountConversations(c.R.Context(), store.CountConversationsParams{WorkspaceID: c.WID(), ProjectID: c.Query("projectId"), IncludeArchived: inc, Kind: kind, Q: q})
		return paged(rows, total, limit, offset), err
	}))
	r.Post("/conversations", s.post(s.createConversation))
	r.Get("/conversations/{id}", s.get(s.conversationDetail))
	r.Post("/conversations/{id}/sessions/{sessionId}/close", s.act(func(c *Ctx) (any, error) {
		sess, err := c.Q().GetProviderSession(c.R.Context(), c.Param("sessionId"))
		if err != nil || sess.WorkspaceID != c.WID() || sess.ConversationID != c.Param("id") {
			return nil, apperr.NotFound("AI session")
		}
		active, _ := c.Q().ListActiveExecutions(c.R.Context(), c.WID())
		for _, e := range active {
			if e.ProviderSessionID == sess.ID {
				return nil, apperr.Conflict("This AI session is still working. Cancel it first.")
			}
		}
		if err := s.Runner.CloseProviderSession(c.R.Context(), c.WID(), sess.ID); err != nil {
			return nil, err
		}
		return map[string]any{"ok": true}, nil
	}))
	r.Patch("/conversations/{id}", s.act(s.updateConversation))
	r.Delete("/conversations/{id}", s.get(func(c *Ctx) (any, error) {
		cv, err := c.Q().GetConversation(c.R.Context(), store.GetConversationParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Conversation")
		}
		if n, _ := c.Q().ListActiveExecutions(c.R.Context(), c.WID()); len(n) > 0 {
			for _, e := range n {
				if e.ConversationID == cv.ID {
					return nil, apperr.Conflict("This conversation has work in progress. Cancel it first.")
				}
			}
		}
		s.Runner.CloseConversationSessions(c.R.Context(), c.WID(), cv.ID)
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			if _, err := tx.Q.DeleteConversation(c.R.Context(), store.DeleteConversationParams{WorkspaceID: c.WID(), ID: cv.ID}); err != nil {
				return err
			}
			return c.emit(tx, "conversation.deleted", cv.ProjectID, "Conversation deleted: "+cv.Title, map[string]any{"id": cv.ID})
		})
		return noContent{}, err
	}))
	r.Put("/conversations/{id}/participants", s.act(s.setParticipants))
	r.Get("/conversations/{id}/messages", s.get(s.listMessages))
	r.Post("/conversations/{id}/messages", s.post(s.sendMessage))
	r.Post("/conversations/{id}/scenarios", s.post(s.runScenario))
	r.Get("/executions", s.get(func(c *Ctx) (any, error) {
		rows, err := c.Q().ListExecutions(c.R.Context(), store.ListExecutionsParams{WorkspaceID: c.WID(), ConversationID: c.Query("conversationId"), Status: c.Query("status"), Lim: 100})
		return map[string]any{"items": nz(rows)}, err
	}))
	r.Get("/executions/{id}", s.get(func(c *Ctx) (any, error) {
		e, err := c.Q().GetExecution(c.R.Context(), store.GetExecutionParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Execution")
		}
		return e, nil
	}))
	r.Post("/executions/{id}/cancel", s.act(func(c *Ctx) (any, error) {
		if err := s.Runner.Cancel(c.R.Context(), c.WID(), c.Param("id")); err != nil {
			return nil, err
		}
		return map[string]any{"ok": true}, nil
	}))
	r.Post("/executions/{id}/retry", s.post(func(c *Ctx) (any, error) {
		e, err := s.Runner.Retry(c.R.Context(), c.WID(), c.Param("id"), c.P.User.ID)
		return created{e}, err
	}))
	r.Get("/blockers", s.get(func(c *Ctx) (any, error) {
		rows, err := c.Q().ListBlockers(c.R.Context(), store.ListBlockersParams{WorkspaceID: c.WID(), ConversationID: c.Query("conversationId"), Status: c.Query("status")})
		return map[string]any{"items": nz(rows)}, err
	}))
	r.Post("/blockers/{id}/resolve", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Answer string `json:"answer" validate:"required,min=1,max=2000"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		return s.Runner.ResolveBlocker(c.R.Context(), c.WID(), c.Param("id"), strings.TrimSpace(b.Answer), c.P.User.ID)
	}))
	r.Get("/handoffs", s.get(func(c *Ctx) (any, error) {
		rows, err := c.Q().ListHandoffs(c.R.Context(), store.ListHandoffsParams{WorkspaceID: c.WID(), ConversationID: c.Query("conversationId"), ProjectID: c.Query("projectId")})
		return map[string]any{"items": nz(rows)}, err
	}))
}

// TemporaryTTL is how long a temporary conversation lives after its last activity.
const TemporaryTTL = 24 * time.Hour

type conversationCreate struct {
	// Kind is "project" (default when ProjectID is set), "general" or "temporary". Only project conversations have a project.
	Kind           string   `json:"kind" validate:"omitempty,oneof=project general temporary"`
	ProjectID      string   `json:"projectId"`
	ArtifactIDs    []string `json:"artifactIds"`
	Title          string   `json:"title" validate:"omitempty,max=160"`
	ParticipantIDs []string `json:"participantIds"`
	Provider       string   `json:"provider" validate:"omitempty,oneof=mock claude-code codex opencode"`
	Model          string   `json:"model" validate:"omitempty,max=80"`
	Effort         string   `json:"effort" validate:"omitempty,oneof=low medium high xhigh max ultra"`
}

func (s *Server) createConversation(c *Ctx) (any, error) {
	var b conversationCreate
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	ctx := c.R.Context()
	kind := b.Kind
	if kind == "" {
		kind = "general"
		if b.ProjectID != "" {
			kind = "project"
		}
	}
	var p store.Project
	if kind == "project" {
		var err error
		if p, err = c.Q().GetProject(ctx, store.GetProjectParams{WorkspaceID: c.WID(), ID: b.ProjectID}); err != nil {
			return nil, apperr.Field("projectId", "is not a project of this workspace")
		}
		if p.ArchivedAt != nil {
			return nil, apperr.Conflict("This project is archived.")
		}
	} else if b.ProjectID != "" {
		return nil, apperr.Field("projectId", "is only used by project conversations")
	}
	var expires *string
	if kind == "temporary" {
		t := time.Now().Add(TemporaryTTL).UTC().Format(time.RFC3339)
		expires = &t
	}
	if err := checkExecConfig(b.Provider, b.Model, b.Effort); err != nil {
		return nil, err
	}
	empIDs, err := c.checkEmployees(b.ParticipantIDs)
	if err != nil {
		return nil, err
	}
	var cv store.Conversation
	err = s.Bus.Tx(ctx, func(tx *eventsTx) error {
		var err error
		cv, err = tx.Q.CreateConversation(ctx, store.CreateConversationParams{ID: ids.New(ids.Conversation), WorkspaceID: c.WID(), ProjectID: p.ID, Kind: kind,
			Title: strings.TrimSpace(b.Title), Provider: b.Provider, Model: b.Model, Effort: b.Effort, ExpiresAt: expires, CreatedBy: c.P.User.ID})
		if err != nil {
			return err
		}
		for _, id := range b.ArtifactIDs {
			if _, err := tx.Q.GetArtifact(ctx, store.GetArtifactParams{WorkspaceID: c.WID(), ID: id}); err != nil {
				return apperr.Field("artifactIds", "contains an artifact that does not exist")
			}
			if err := tx.Q.LinkArtifact(ctx, store.LinkArtifactParams{ArtifactID: id, TargetType: "conversation", TargetID: cv.ID}); err != nil {
				return err
			}
		}
		for _, id := range empIDs {
			if err := tx.Q.AddConversationParticipant(ctx, store.AddConversationParticipantParams{ConversationID: cv.ID, EmployeeID: id}); err != nil {
				return err
			}
		}
		_, err = tx.Emit(events.New{WorkspaceID: c.WID(), Type: events.ConversationNew, ProjectID: p.ID, ConversationID: cv.ID, ActorType: "user", ActorID: c.P.User.ID,
			Activity: kind != "temporary", Summary: "Conversation started: " + cv.Title, Payload: cv})
		return err
	})
	return created{cv}, err
}

func (s *Server) conversationDetail(c *Ctx) (any, error) {
	ctx := c.R.Context()
	cv, err := c.Q().GetConversation(ctx, store.GetConversationParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Conversation")
	}
	parts, _ := c.Q().ListConversationParticipants(ctx, cv.ID)
	execs, _ := c.Q().ListConversationExecutions(ctx, cv.ID)
	blockers, _ := c.Q().ListBlockers(ctx, store.ListBlockersParams{WorkspaceID: c.WID(), ConversationID: cv.ID})
	handoffs, _ := c.Q().ListHandoffs(ctx, store.ListHandoffsParams{WorkspaceID: c.WID(), ConversationID: cv.ID})
	var project any // null for general and temporary conversations
	if cv.ProjectID != "" {
		if p, err := c.Q().GetProject(ctx, store.GetProjectParams{WorkspaceID: c.WID(), ID: cv.ProjectID}); err == nil {
			project = p
		}
	}
	sessions, _ := c.Q().ListConversationSessions(ctx, cv.ID)
	return map[string]any{"conversation": cv, "project": project, "sessions": nz(sessions), "participants": nz(parts), "executions": nz(execs), "blockers": nz(blockers), "handoffs": nz(handoffs)}, nil
}

func (s *Server) updateConversation(c *Ctx) (any, error) {
	var b struct {
		Title    *string `json:"title" validate:"omitempty,min=1,max=160"`
		Provider *string `json:"provider"`
		Model    *string `json:"model" validate:"omitempty,max=80"`
		Effort   *string `json:"effort"`
		Archived *bool   `json:"archived"`
		// Keep turns a temporary conversation into a saved one (general, or project if it has a project).
		Keep bool `json:"keep"`
		// ClearConfig reverts to each employee's own provider settings.
		ClearConfig bool `json:"clearConfig"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	cv, err := c.Q().GetConversation(c.R.Context(), store.GetConversationParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Conversation")
	}
	if b.Title != nil {
		cv.Title = strings.TrimSpace(*b.Title)
	}
	if b.ClearConfig {
		cv.Provider, cv.Model, cv.Effort = "", "", ""
	}
	if b.Provider != nil {
		if *b.Provider != cv.Provider && b.Model == nil {
			cv.Model = ""
		}
		cv.Provider = *b.Provider
	}
	if b.Model != nil {
		cv.Model = *b.Model
	}
	if b.Effort != nil {
		switch *b.Effort {
		case "", "low", "medium", "high", "xhigh", "max", "ultra":
			cv.Effort = *b.Effort
		default:
			return nil, apperr.Field("effort", "must be low, medium, high, xhigh, max or ultra")
		}
	}
	if cv.Provider != "" {
		if cv.Provider, cv.Model, _, err = normalizeProvider(cv.Provider, cv.Model, ""); err != nil {
			return nil, err
		}
	}
	if b.Keep && cv.Kind == "temporary" {
		cv.Kind, cv.ExpiresAt = "general", nil
		if cv.ProjectID != "" {
			cv.Kind = "project"
		}
	}
	if b.Archived != nil {
		if *b.Archived {
			now := ids.Now()
			cv.ArchivedAt = &now
		} else {
			cv.ArchivedAt = nil
		}
	}
	var out store.Conversation
	err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
		var err error
		out, err = tx.Q.UpdateConversation(c.R.Context(), store.UpdateConversationParams{Title: cv.Title, Provider: cv.Provider, Model: cv.Model, Effort: cv.Effort,
			ArchivedAt: cv.ArchivedAt, Kind: cv.Kind, ExpiresAt: cv.ExpiresAt, WorkspaceID: c.WID(), ID: cv.ID})
		if err != nil {
			return err
		}
		_, err = tx.Emit(events.New{WorkspaceID: c.WID(), Type: events.ConversationUpd, ProjectID: out.ProjectID, ConversationID: out.ID, ActorType: "user", ActorID: c.P.User.ID, Payload: out})
		return err
	})
	return out, err
}

func (s *Server) setParticipants(c *Ctx) (any, error) {
	var b struct {
		EmployeeIDs []string `json:"employeeIds"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	cv, err := c.Q().GetConversation(c.R.Context(), store.GetConversationParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Conversation")
	}
	empIDs, err := c.checkEmployees(b.EmployeeIDs)
	if err != nil {
		return nil, err
	}
	err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
		ctx := c.R.Context()
		if err := tx.Q.ClearConversationParticipants(ctx, cv.ID); err != nil {
			return err
		}
		for _, id := range empIDs {
			if err := tx.Q.AddConversationParticipant(ctx, store.AddConversationParticipantParams{ConversationID: cv.ID, EmployeeID: id}); err != nil {
				return err
			}
		}
		_, err := tx.Emit(events.New{WorkspaceID: c.WID(), Type: events.ConversationUpd, ProjectID: cv.ProjectID, ConversationID: cv.ID, ActorType: "user", ActorID: c.P.User.ID, Payload: cv})
		return err
	})
	if err != nil {
		return nil, err
	}
	parts, _ := c.Q().ListConversationParticipants(c.R.Context(), cv.ID)
	return map[string]any{"participants": nz(parts)}, nil
}

func (s *Server) listMessages(c *Ctx) (any, error) {
	cv, err := c.Q().GetConversation(c.R.Context(), store.GetConversationParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Conversation")
	}
	limit := int64(100)
	if l, _ := c.Page(); c.Query("limit") != "" {
		limit = l
	}
	rows, err := c.Q().ListMessages(c.R.Context(), store.ListMessagesParams{ConversationID: cv.ID, Before: c.Query("before"), Lim: limit + 1})
	if err != nil {
		return nil, err
	}
	more := int64(len(rows)) > limit
	if more {
		rows = rows[:limit]
	}
	for i, j := 0, len(rows)-1; i < j; i, j = i+1, j-1 { // oldest first
		rows[i], rows[j] = rows[j], rows[i]
	}
	var lastSeq int64
	lastSeq, _ = c.Q().MaxEventSeq(c.R.Context(), c.WID())
	return map[string]any{"items": nz(rows), "hasMore": more, "asOfSeq": lastSeq}, nil
}

func (s *Server) sendMessage(c *Ctx) (any, error) {
	var b struct {
		Content  string   `json:"content" validate:"required,min=1,max=3000000"`
		Mentions []string `json:"mentions"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	turn := orchestrator.TurnRequest{WorkspaceID: c.WID(), ConversationID: c.Param("id"), UserID: c.P.User.ID,
		Content: strings.TrimSpace(b.Content), Mentions: b.Mentions}
	if ic := internalOf(c.R); ic != nil && ic.Actor.EmployeeID != "" {
		// An employee's message: authored by them, and linked to the run that sent it so chains can be limited.
		turn.AuthorEmployeeID, turn.ParentExecutionID = ic.Actor.EmployeeID, ic.Actor.ExecutionID
	}
	res, err := s.Runner.StartTurn(c.R.Context(), turn)
	if err != nil {
		return nil, err
	}
	return created{res}, nil
}

func (s *Server) runScenario(c *Ctx) (any, error) {
	if !s.Settings(c.R.Context()).DemoControls {
		return nil, apperr.Forbidden("Demo controls are disabled. Enable them in Settings (or run `relay demo seed`).")
	}
	var b struct {
		Scenario string `json:"scenario" validate:"required,oneof=single handoff concurrent blocked failure context"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	res, err := s.Runner.StartScenario(c.R.Context(), orchestrator.ScenarioRequest{WorkspaceID: c.WID(), ConversationID: c.Param("id"), UserID: c.P.User.ID, Scenario: b.Scenario})
	if err != nil {
		return nil, err
	}
	return created{res}, nil
}

var _ = executor.ScenarioSingle
