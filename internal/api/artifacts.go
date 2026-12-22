package api

import (
	"encoding/json"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/orchestrator"
	"github.com/psylog/relay/internal/store"
)

// promptTemplate is a reusable instruction for the "Create artifact" action.
type promptTemplate struct {
	ID          string `json:"id"`
	Label       string `json:"label"`
	Description string `json:"description"`
	Type        string `json:"type"` // artifact type the result is saved as
	Prompt      string `json:"prompt"`
	Customized  bool   `json:"customized"`
}

var defaultPrompts = []promptTemplate{
	{ID: "summary", Label: "Summarize progress", Description: "What was asked, what is done, what is still open.", Type: "summary",
		Prompt: "Summarize the progress of this conversation. Cover what was asked, what has been done, and what is still open. Use short sections and bullet points."},
	{ID: "handoff", Label: "Create handoff", Description: "Everything the next person needs to pick the work up.", Type: "handoff",
		Prompt: "Write a handoff note for whoever continues this work. Include the goal, the current state, decisions already made, open questions, and the recommended next steps."},
	{ID: "decision", Label: "Document decisions", Description: "The decisions made and why.", Type: "decision",
		Prompt: "List the decisions made in this conversation. For each, state the decision, the reasoning behind it, and any alternatives that were rejected."},
	{ID: "report", Label: "Generate work report", Description: "A short report of the work done.", Type: "report",
		Prompt: "Write a short work report: what was accomplished, what changed, any problems encountered, and what remains. Keep it factual and suitable for sharing."},
	{ID: "shutdown", Label: "Project summary (before shutdown)", Description: "A full, detailed snapshot to resume from after sleep or shutdown. Updates the earlier one if it exists.", Type: "summary",
		Prompt: "Write a full, detailed project summary so work can resume cold after the machine is shut down. Cover: the project goal and scope; current state of the work (done, in progress, not started); the architecture and key files or components touched, with paths; decisions made and why; open questions, blockers and risks; commands, environment or setup needed to continue; uncommitted or half-finished changes; and an ordered list of next steps. Be specific and factual, with no filler. This replaces any earlier project summary, so keep everything still true and update what changed."},
	{ID: "custom", Label: "Custom prompt", Description: "Write your own instruction each time.", Type: "custom", Prompt: ""},
}

// promptsOf merges the workspace's saved overrides over the defaults.
func promptsOf(ws *store.Workspace) []promptTemplate {
	settings := map[string]any{}
	_ = json.Unmarshal(ws.Settings, &settings)
	saved, _ := settings["prompts"].(map[string]any)
	out := make([]promptTemplate, len(defaultPrompts))
	copy(out, defaultPrompts)
	for i := range out {
		if v, ok := saved[out[i].ID].(string); ok && strings.TrimSpace(v) != "" {
			out[i].Prompt, out[i].Customized = v, true
		}
	}
	return out
}

func (s *Server) savePrompts(c *Ctx, mutate func(map[string]any)) error {
	ws := *c.WS
	settings := map[string]any{}
	_ = json.Unmarshal(ws.Settings, &settings)
	saved, _ := settings["prompts"].(map[string]any)
	if saved == nil {
		saved = map[string]any{}
	}
	mutate(saved)
	settings["prompts"] = saved
	_, err := s.DB.W.UpdateWorkspace(c.R.Context(), store.UpdateWorkspaceParams{Name: ws.Name, Description: ws.Description, Settings: jsonx.Of(settings), ID: ws.ID})
	return err
}

type artifactBody struct {
	Name           string `json:"name" validate:"required,min=1,max=160"`
	Type           string `json:"type" validate:"omitempty,oneof=summary handoff decision notes report custom"`
	Content        string `json:"content" validate:"max=200000"`
	ConversationID string `json:"conversationId"`
	ExecutionID    string `json:"executionId"`
	AuthorID       string `json:"authorEmployeeId"`
	ProjectID      string `json:"projectId"`
}

func (s *Server) mountArtifacts(r chi.Router) {
	r.Get("/prompts", s.get(func(c *Ctx) (any, error) { return map[string]any{"items": promptsOf(c.WS)}, nil }))
	r.Put("/prompts/{id}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Prompt string `json:"prompt" validate:"required,min=1,max=4000"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		id := c.Param("id")
		if id == "custom" || !knownPrompt(id) {
			return nil, apperr.NotFound("Prompt")
		}
		if err := s.savePrompts(c, func(m map[string]any) { m[id] = strings.TrimSpace(b.Prompt) }); err != nil {
			return nil, err
		}
		ws, _ := c.Q().GetWorkspace(c.R.Context(), c.WID())
		return map[string]any{"items": promptsOf(&ws)}, nil
	}))
	r.Delete("/prompts/{id}", s.act(func(c *Ctx) (any, error) {
		id := c.Param("id")
		if !knownPrompt(id) {
			return nil, apperr.NotFound("Prompt")
		}
		if err := s.savePrompts(c, func(m map[string]any) { delete(m, id) }); err != nil {
			return nil, err
		}
		ws, _ := c.Q().GetWorkspace(c.R.Context(), c.WID())
		return map[string]any{"items": promptsOf(&ws)}, nil
	}))

	r.Get("/artifacts", s.get(func(c *Ctx) (any, error) {
		limit, offset := c.Page()
		rows, err := c.Q().ListArtifacts(c.R.Context(), store.ListArtifactsParams{WorkspaceID: c.WID(), ProjectID: c.Query("projectId"), ConversationID: c.Query("conversationId"),
			Type: c.Query("type"), Q: c.Query("q"), Lim: limit, Off: offset})
		if err != nil {
			return nil, err
		}
		total := int64(len(rows)) + offset
		if int64(len(rows)) == limit {
			total++ // more may exist; the client pages until a short page
		}
		return paged(rows, total, limit, offset), nil
	}))
	r.Post("/artifacts", s.post(s.createArtifact))
	r.Get("/artifacts/{id}", s.get(func(c *Ctx) (any, error) {
		a, err := c.Q().GetArtifact(c.R.Context(), store.GetArtifactParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Artifact")
		}
		versions, _ := c.Q().ListArtifactVersions(c.R.Context(), a.ID)
		links, _ := c.Q().ListArtifactLinks(c.R.Context(), a.ID)
		var conv any
		if a.ConversationID != "" {
			if cv, err := c.Q().GetConversation(c.R.Context(), store.GetConversationParams{WorkspaceID: c.WID(), ID: a.ConversationID}); err == nil {
				conv = map[string]any{"id": cv.ID, "title": cv.Title, "kind": cv.Kind}
			}
		}
		var author any
		if a.AuthorType == "employee" {
			if e, err := c.Q().GetEmployee(c.R.Context(), store.GetEmployeeParams{WorkspaceID: c.WID(), ID: a.AuthorID}); err == nil {
				author = e
			}
		}
		return map[string]any{"artifact": a, "versions": nz(versions), "links": nz(links), "conversation": conv, "author": author}, nil
	}))
	r.Patch("/artifacts/{id}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Name    *string `json:"name" validate:"omitempty,min=1,max=160"`
			Type    *string `json:"type" validate:"omitempty,oneof=summary handoff decision notes report custom"`
			Content *string `json:"content" validate:"omitempty,max=200000"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		a, err := c.Q().GetArtifact(c.R.Context(), store.GetArtifactParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Artifact")
		}
		changed := false
		if b.Name != nil && strings.TrimSpace(*b.Name) != a.Name {
			a.Name, changed = strings.TrimSpace(*b.Name), true
		}
		if b.Type != nil && *b.Type != a.Type {
			a.Type, changed = *b.Type, true
		}
		if b.Content != nil && *b.Content != a.Content {
			a.Content, changed = *b.Content, true
		}
		if !changed {
			return a, nil
		}
		var out store.Artifact
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			if out, err = tx.Q.UpdateArtifact(c.R.Context(), store.UpdateArtifactParams{Name: a.Name, Type: a.Type, Content: a.Content, WorkspaceID: c.WID(), ID: a.ID}); err != nil {
				return err
			}
			if err := tx.Q.AddArtifactVersion(c.R.Context(), store.AddArtifactVersionParams{ArtifactID: out.ID, Version: out.Version, Name: out.Name, Content: out.Content, EditedBy: c.P.User.ID}); err != nil {
				return err
			}
			return c.emit(tx, "artifact.updated", out.ProjectID, "Artifact updated: "+out.Name, out)
		})
		return out, err
	}))
	r.Delete("/artifacts/{id}", s.get(func(c *Ctx) (any, error) {
		a, err := c.Q().GetArtifact(c.R.Context(), store.GetArtifactParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Artifact")
		}
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			if _, err := tx.Q.DeleteArtifact(c.R.Context(), store.DeleteArtifactParams{WorkspaceID: c.WID(), ID: a.ID}); err != nil {
				return err
			}
			return c.emit(tx, "artifact.deleted", a.ProjectID, "Artifact deleted: "+a.Name, map[string]any{"id": a.ID})
		})
		return noContent{}, err
	}))
	r.Post("/artifacts/{id}/links", s.act(func(c *Ctx) (any, error) {
		var b struct {
			TargetType string `json:"targetType" validate:"required,oneof=conversation task"`
			TargetID   string `json:"targetId" validate:"required"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		a, err := c.Q().GetArtifact(c.R.Context(), store.GetArtifactParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Artifact")
		}
		if err := s.checkLinkTarget(c, b.TargetType, b.TargetID); err != nil {
			return nil, err
		}
		if err := s.DB.W.LinkArtifact(c.R.Context(), store.LinkArtifactParams{ArtifactID: a.ID, TargetType: b.TargetType, TargetID: b.TargetID}); err != nil {
			return nil, err
		}
		return map[string]any{"ok": true}, nil
	}))
	r.Delete("/artifacts/{id}/links", s.act(func(c *Ctx) (any, error) {
		a, err := c.Q().GetArtifact(c.R.Context(), store.GetArtifactParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Artifact")
		}
		if err := s.DB.W.UnlinkArtifact(c.R.Context(), store.UnlinkArtifactParams{ArtifactID: a.ID, TargetType: c.Query("targetType"), TargetID: c.Query("targetId")}); err != nil {
			return nil, err
		}
		return map[string]any{"ok": true}, nil
	}))

	r.Get("/conversations/{id}/artifacts", s.get(func(c *Ctx) (any, error) {
		cv, err := c.Q().GetConversation(c.R.Context(), store.GetConversationParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Conversation")
		}
		made, _ := c.Q().ListArtifacts(c.R.Context(), store.ListArtifactsParams{WorkspaceID: c.WID(), ConversationID: cv.ID, Lim: 200})
		attached, _ := c.Q().ListLinkedArtifacts(c.R.Context(), store.ListLinkedArtifactsParams{TargetType: "conversation", TargetID: cv.ID})
		return map[string]any{"created": nz(made), "attached": nz(attached)}, nil
	}))
	r.Put("/conversations/{id}/artifacts", s.act(func(c *Ctx) (any, error) {
		var b struct {
			ArtifactIDs []string `json:"artifactIds"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		cv, err := c.Q().GetConversation(c.R.Context(), store.GetConversationParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Conversation")
		}
		want := uniq(b.ArtifactIDs)
		for _, id := range want {
			if _, err := c.Q().GetArtifact(c.R.Context(), store.GetArtifactParams{WorkspaceID: c.WID(), ID: id}); err != nil {
				return nil, apperr.Field("artifactIds", "contains an artifact that does not exist")
			}
		}
		have, _ := c.Q().ListLinkedArtifacts(c.R.Context(), store.ListLinkedArtifactsParams{TargetType: "conversation", TargetID: cv.ID})
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			for _, h := range have {
				if err := tx.Q.UnlinkArtifact(c.R.Context(), store.UnlinkArtifactParams{ArtifactID: h.ID, TargetType: "conversation", TargetID: cv.ID}); err != nil {
					return err
				}
			}
			for _, id := range want {
				if err := tx.Q.LinkArtifact(c.R.Context(), store.LinkArtifactParams{ArtifactID: id, TargetType: "conversation", TargetID: cv.ID}); err != nil {
					return err
				}
			}
			return nil
		})
		if err != nil {
			return nil, err
		}
		attached, _ := c.Q().ListLinkedArtifacts(c.R.Context(), store.ListLinkedArtifactsParams{TargetType: "conversation", TargetID: cv.ID})
		return map[string]any{"attached": nz(attached)}, nil
	}))
	r.Post("/conversations/{id}/artifact-drafts", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Template    string `json:"template" validate:"required"`
			Instruction string `json:"instruction" validate:"max=4000"`
			EmployeeID  string `json:"employeeId"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		var tpl *promptTemplate
		for _, p := range promptsOf(c.WS) {
			if p.ID == b.Template {
				p := p
				tpl = &p
			}
		}
		if tpl == nil {
			return nil, apperr.Field("template", "is not a known prompt")
		}
		instruction := strings.TrimSpace(b.Instruction)
		if instruction == "" {
			instruction = tpl.Prompt
		}
		if strings.TrimSpace(instruction) == "" {
			return nil, apperr.Field("instruction", "is required for a custom prompt")
		}
		exec, err := s.Runner.StartDraft(c.R.Context(), orchestrator.DraftRequest{WorkspaceID: c.WID(), ConversationID: c.Param("id"), UserID: c.P.User.ID,
			EmployeeID: b.EmployeeID, Instruction: instruction, Kind: tpl.Type})
		return created{map[string]any{"execution": exec, "template": tpl}}, err
	}))
}

func knownPrompt(id string) bool {
	for _, p := range defaultPrompts {
		if p.ID == id {
			return true
		}
	}
	return false
}

func (s *Server) checkLinkTarget(c *Ctx, typ, id string) error {
	var err error
	switch typ {
	case "conversation":
		_, err = c.Q().GetConversation(c.R.Context(), store.GetConversationParams{WorkspaceID: c.WID(), ID: id})
	case "task":
		_, err = c.Q().GetTask(c.R.Context(), store.GetTaskParams{WorkspaceID: c.WID(), ID: id})
	}
	if err != nil {
		return apperr.Field("targetId", "does not exist in this workspace")
	}
	return nil
}

func (s *Server) createArtifact(c *Ctx) (any, error) {
	var b artifactBody
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	if b.Type == "" {
		b.Type = "notes"
	}
	ctx := c.R.Context()
	project := b.ProjectID
	if b.ConversationID != "" { // provenance: the project follows the source conversation
		cv, err := c.Q().GetConversation(ctx, store.GetConversationParams{WorkspaceID: c.WID(), ID: b.ConversationID})
		if err != nil {
			return nil, apperr.Field("conversationId", "is not a conversation of this workspace")
		}
		project = cv.ProjectID
	}
	if project != "" {
		if _, err := c.Q().GetProject(ctx, store.GetProjectParams{WorkspaceID: c.WID(), ID: project}); err != nil {
			return nil, apperr.Field("projectId", "is not a project of this workspace")
		}
	}
	authorType, authorID := "user", c.P.User.ID
	if b.AuthorID != "" {
		if _, err := c.Q().GetEmployee(ctx, store.GetEmployeeParams{WorkspaceID: c.WID(), ID: b.AuthorID}); err != nil {
			return nil, apperr.Field("authorEmployeeId", "is not an employee of this workspace")
		}
		authorType, authorID = "employee", b.AuthorID
	}
	var out store.Artifact
	err := s.Bus.Tx(ctx, func(tx *eventsTx) error {
		var err error
		out, err = tx.Q.CreateArtifact(ctx, store.CreateArtifactParams{ID: ids.New(ids.Artifact), WorkspaceID: c.WID(), ProjectID: project, ConversationID: b.ConversationID,
			ExecutionID: b.ExecutionID, AuthorType: authorType, AuthorID: authorID, Name: strings.TrimSpace(b.Name), Type: b.Type, Content: b.Content, CreatedBy: c.P.User.ID})
		if err != nil {
			return err
		}
		if err := tx.Q.AddArtifactVersion(ctx, store.AddArtifactVersionParams{ArtifactID: out.ID, Version: 1, Name: out.Name, Content: out.Content, EditedBy: c.P.User.ID}); err != nil {
			return err
		}
		return c.emit(tx, "artifact.created", out.ProjectID, "Artifact saved: "+out.Name, out)
	})
	return created{out}, err
}
