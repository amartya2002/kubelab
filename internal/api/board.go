package api

import (
	"encoding/json"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
)

const (
	idLabel   = "lbl"
	idComment = "cmt"
	idCheck   = "chk"
	idView    = "viw"
)

// shiftDate moves a YYYY-MM-DD date by one recurrence step; weekdays skips Saturday and Sunday.
func shiftDate(day, recurrence string) string {
	if day == "" {
		return ""
	}
	t, err := time.Parse("2006-01-02", day)
	if err != nil {
		return day
	}
	switch recurrence {
	case "daily":
		t = t.AddDate(0, 0, 1)
	case "weekdays":
		t = t.AddDate(0, 0, 1)
		for t.Weekday() == time.Saturday || t.Weekday() == time.Sunday {
			t = t.AddDate(0, 0, 1)
		}
	case "weekly":
		t = t.AddDate(0, 0, 7)
	case "monthly":
		t = t.AddDate(0, 1, 0)
	}
	return t.Format("2006-01-02")
}

// checkParent makes sure a parent is in the same project and does not create a loop.
func (c *Ctx) checkParent(t store.Task, parentID string) (*string, error) {
	if parentID == "" {
		return nil, nil
	}
	if parentID == t.ID {
		return nil, apperr.Field("parentId", "a task cannot be its own parent")
	}
	for id, hops := parentID, 0; id != "" && hops < 50; hops++ {
		p, err := c.Q().GetTask(c.R.Context(), store.GetTaskParams{WorkspaceID: c.WID(), ID: id})
		if err != nil || p.ProjectID != t.ProjectID {
			return nil, apperr.Field("parentId", "is not a task of the same project")
		}
		if p.ID == t.ID {
			return nil, apperr.Field("parentId", "would create a loop")
		}
		id = str(p.ParentID)
	}
	return &parentID, nil
}

// writeLabels replaces a task's labels, keeping only labels of the task's own project.
func (s *Server) writeLabels(c *Ctx, tx *eventsTx, t store.Task, labelIDs []string) error {
	ctx := c.R.Context()
	labelIDs = uniq(labelIDs)
	for _, id := range labelIDs {
		l, err := tx.Q.GetLabel(ctx, store.GetLabelParams{WorkspaceID: c.WID(), ID: id})
		if err != nil || l.ProjectID != t.ProjectID {
			return apperr.Field("labelIds", "contains a label that is not part of this project")
		}
	}
	if err := tx.Q.ClearTaskLabels(ctx, t.ID); err != nil {
		return err
	}
	for _, id := range labelIDs {
		if err := tx.Q.AddTaskLabel(ctx, store.AddTaskLabelParams{TaskID: t.ID, LabelID: id}); err != nil {
			return err
		}
	}
	return nil
}

// writeLabelNames replaces a task's labels by name, creating labels the task's project does not have yet.
func (s *Server) writeLabelNames(c *Ctx, tx *eventsTx, t store.Task, names []string) error {
	ctx := c.R.Context()
	have, err := tx.Q.ListProjectLabels(ctx, t.ProjectID)
	if err != nil {
		return err
	}
	byName := map[string]store.TaskLabel{}
	for _, l := range have {
		byName[strings.ToLower(l.Name)] = l
	}
	var idsOut []string
	for _, n := range uniq(names) {
		n = strings.TrimSpace(n)
		if n == "" {
			continue
		}
		l, ok := byName[strings.ToLower(n)]
		if !ok {
			if l, err = tx.Q.CreateLabel(ctx, store.CreateLabelParams{ID: ids.New(idLabel), WorkspaceID: c.WID(), ProjectID: t.ProjectID, Name: n, Color: "#6366f1"}); err != nil {
				return err
			}
		}
		idsOut = append(idsOut, l.ID)
	}
	return s.writeLabels(c, tx, t, idsOut)
}

func (s *Server) emitTask(c *Ctx, tx *eventsTx, t store.Task, summary string) error {
	_, err := tx.Emit(events.New{WorkspaceID: c.WID(), Type: events.TaskUpdated, ProjectID: t.ProjectID, TaskID: t.ID, ActorType: "user", ActorID: c.P.User.ID, Activity: true, Summary: summary, Payload: t})
	return err
}

func (s *Server) mountBoard(r chi.Router) {
	r.Get("/projects/{id}/labels", s.get(func(c *Ctx) (any, error) {
		rows, err := c.Q().ListProjectLabels(c.R.Context(), c.Param("id"))
		return map[string]any{"items": nz(rows)}, err
	}))
	s.mountBoards(r)

	r.Post("/projects/{id}/labels", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Name  string `json:"name" validate:"required,min=1,max=40"`
			Color string `json:"color" validate:"omitempty,max=20"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		p, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Project")
		}
		if b.Color == "" {
			b.Color = "#6366f1"
		}
		l, err := s.DB.W.CreateLabel(c.R.Context(), store.CreateLabelParams{ID: ids.New(idLabel), WorkspaceID: c.WID(), ProjectID: p.ID, Name: strings.TrimSpace(b.Name), Color: b.Color})
		if err != nil {
			return nil, apperr.Conflict("A label with that name already exists in this project.")
		}
		return created{l}, nil
	}))
	r.Patch("/labels/{id}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Name  *string `json:"name" validate:"omitempty,min=1,max=40"`
			Color *string `json:"color" validate:"omitempty,max=20"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		l, err := c.Q().GetLabel(c.R.Context(), store.GetLabelParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Label")
		}
		if b.Name != nil {
			l.Name = strings.TrimSpace(*b.Name)
		}
		if b.Color != nil {
			l.Color = *b.Color
		}
		out, err := s.DB.W.UpdateLabel(c.R.Context(), store.UpdateLabelParams{Name: l.Name, Color: l.Color, WorkspaceID: c.WID(), ID: l.ID})
		if err != nil {
			return nil, apperr.Conflict("A label with that name already exists in this project.")
		}
		return out, nil
	}))
	r.Delete("/labels/{id}", s.get(func(c *Ctx) (any, error) {
		if n, _ := s.DB.W.DeleteLabel(c.R.Context(), store.DeleteLabelParams{WorkspaceID: c.WID(), ID: c.Param("id")}); n == 0 {
			return nil, apperr.NotFound("Label")
		}
		return noContent{}, nil
	}))
	r.Put("/tasks/{id}/labels", s.act(func(c *Ctx) (any, error) {
		var b struct {
			LabelIDs []string `json:"labelIds"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		t, err := c.Q().GetTask(c.R.Context(), store.GetTaskParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Task")
		}
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			if err := s.writeLabels(c, tx, t, b.LabelIDs); err != nil {
				return err
			}
			return s.emitTask(c, tx, t, "Labels updated: "+t.Title)
		})
		if err != nil {
			return nil, err
		}
		return s.taskDetail(c)
	}))

	r.Post("/tasks/{id}/comments", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Body string `json:"body" validate:"required,min=1,max=5000"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		t, err := c.Q().GetTask(c.R.Context(), store.GetTaskParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Task")
		}
		var out store.TaskComment
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			out, err = tx.Q.CreateTaskComment(c.R.Context(), store.CreateTaskCommentParams{ID: ids.New(idComment), WorkspaceID: c.WID(), TaskID: t.ID, AuthorID: c.P.User.ID, AuthorName: c.P.User.Name, Body: strings.TrimSpace(b.Body)})
			if err != nil {
				return err
			}
			return s.emitTask(c, tx, t, "Comment on: "+t.Title)
		})
		return created{out}, err
	}))
	r.Delete("/task-comments/{id}", s.get(func(c *Ctx) (any, error) {
		if n, _ := s.DB.W.DeleteTaskComment(c.R.Context(), store.DeleteTaskCommentParams{WorkspaceID: c.WID(), ID: c.Param("id")}); n == 0 {
			return nil, apperr.NotFound("Comment")
		}
		return noContent{}, nil
	}))

	r.Post("/tasks/{id}/checklist", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Text string `json:"text" validate:"required,min=1,max=300"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		t, err := c.Q().GetTask(c.R.Context(), store.GetTaskParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Task")
		}
		item, err := s.DB.W.CreateChecklistItem(c.R.Context(), store.CreateChecklistItemParams{ID: ids.New(idCheck), TaskID: t.ID, Text: strings.TrimSpace(b.Text), TaskID_2: t.ID})
		return created{item}, err
	}))
	r.Patch("/checklist/{id}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Text *string `json:"text" validate:"omitempty,min=1,max=300"`
			Done *bool   `json:"done"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		it, err := c.Q().GetChecklistItem(c.R.Context(), store.GetChecklistItemParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Checklist item")
		}
		if b.Text != nil {
			it.Text = strings.TrimSpace(*b.Text)
		}
		if b.Done != nil {
			it.Done = 0
			if *b.Done {
				it.Done = 1
			}
		}
		return s.DB.W.UpdateChecklistItem(c.R.Context(), store.UpdateChecklistItemParams{Text: it.Text, Done: it.Done, ID: it.ID})
	}))
	r.Delete("/checklist/{id}", s.get(func(c *Ctx) (any, error) {
		it, err := c.Q().GetChecklistItem(c.R.Context(), store.GetChecklistItemParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Checklist item")
		}
		_, err = s.DB.W.DeleteChecklistItem(c.R.Context(), it.ID)
		return noContent{}, err
	}))

	r.Patch("/views/{id}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Name   *string         `json:"name" validate:"omitempty,min=1,max=60"`
			Config json.RawMessage `json:"config"`
			Shared *bool           `json:"shared"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		v, err := c.Q().GetBoardView(c.R.Context(), store.GetBoardViewParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("View")
		}
		if b.Name != nil {
			v.Name = strings.TrimSpace(*b.Name)
		}
		if len(b.Config) > 0 && json.Valid(b.Config) {
			v.Config = string(b.Config)
		}
		if b.Shared != nil {
			v.Shared = 0
			if *b.Shared {
				v.Shared = 1
			}
		}
		return s.DB.W.UpdateBoardView(c.R.Context(), store.UpdateBoardViewParams{Name: v.Name, Config: v.Config, Shared: v.Shared, WorkspaceID: c.WID(), ID: v.ID})
	}))
	r.Delete("/views/{id}", s.get(func(c *Ctx) (any, error) {
		if n, _ := s.DB.W.DeleteBoardView(c.R.Context(), store.DeleteBoardViewParams{WorkspaceID: c.WID(), ID: c.Param("id")}); n == 0 {
			return nil, apperr.NotFound("View")
		}
		return noContent{}, nil
	}))
}
