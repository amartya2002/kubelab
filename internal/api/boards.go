package api

import (
	"encoding/json"
	"regexp"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
)

const idBoard = "brd"

type boardOut struct {
	store.Board
	ProjectIDs []string `json:"projectIds"`
	LabelNames []string `json:"labelNames"`
}

func decodeList(raw string) []string {
	var out []string
	_ = json.Unmarshal([]byte(raw), &out)
	if out == nil {
		out = []string{}
	}
	return out
}

func newBoardOut(b store.Board) boardOut {
	return boardOut{Board: b, ProjectIDs: decodeList(b.ProjectIds), LabelNames: decodeList(b.LabelNames)}
}

var nonKey = regexp.MustCompile(`[^A-Z0-9]`)

// boardKey makes a short upper-case key from a name when none is given.
func boardKey(name string) string {
	k := nonKey.ReplaceAllString(strings.ToUpper(name), "")
	if len(k) > 4 {
		k = k[:4]
	}
	return k
}

type boardBody struct {
	Name        string   `json:"name" validate:"required,min=1,max=80"`
	Key         string   `json:"key" validate:"omitempty,max=6"`
	Description string   `json:"description" validate:"max=1000"`
	Color       string   `json:"color" validate:"omitempty,max=20"`
	ProjectIDs  []string `json:"projectIds"`
	LabelNames  []string `json:"labelNames"`
}

// checkBoardProjects keeps only projects of this workspace and requires at least one.
func (c *Ctx) checkBoardProjects(projectIDs []string) ([]string, error) {
	projectIDs = uniq(projectIDs)
	if len(projectIDs) == 0 {
		return nil, apperr.Field("projectIds", "pick at least one project")
	}
	for _, id := range projectIDs {
		if _, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: id}); err != nil {
			return nil, apperr.Field("projectIds", "contains a project that is not in this workspace")
		}
	}
	return projectIDs, nil
}

func cleanNames(in []string) []string {
	out := []string{}
	for _, n := range uniq(in) {
		if n = strings.TrimSpace(n); n != "" {
			out = append(out, n)
		}
	}
	return out
}

// boardTasks returns the board's tasks: those of its projects, narrowed to its labels when it has any.
func (c *Ctx) boardTasks(b boardOut) ([]store.ListTasksInProjectsRow, []store.TaskLabel, []store.TaskLabelLink, error) {
	ctx := c.R.Context()
	tasks, err := c.Q().ListTasksInProjects(ctx, store.ListTasksInProjectsParams{WorkspaceID: c.WID(), ProjectIds: b.ProjectIDs})
	if err != nil {
		return nil, nil, nil, err
	}
	labels, err := c.Q().ListLabelsInProjects(ctx, b.ProjectIDs)
	if err != nil {
		return nil, nil, nil, err
	}
	links, err := c.Q().ListLabelLinksInProjects(ctx, b.ProjectIDs)
	if err != nil {
		return nil, nil, nil, err
	}
	if len(b.LabelNames) > 0 {
		want := map[string]bool{}
		for _, n := range b.LabelNames {
			want[strings.ToLower(n)] = true
		}
		nameOf := map[string]string{}
		for _, l := range labels {
			nameOf[l.ID] = strings.ToLower(l.Name)
		}
		keep := map[string]bool{}
		for _, k := range links {
			if want[nameOf[k.LabelID]] {
				keep[k.TaskID] = true
			}
		}
		var kept []store.ListTasksInProjectsRow
		for _, t := range tasks {
			if keep[t.ID] {
				kept = append(kept, t)
			}
		}
		tasks = kept
	}
	return tasks, labels, links, nil
}

func (s *Server) mountBoards(r chi.Router) {
	r.Get("/boards", s.get(func(c *Ctx) (any, error) {
		rows, err := c.Q().ListBoards(c.R.Context(), c.WID())
		if err != nil {
			return nil, err
		}
		type item struct {
			boardOut
			Total int `json:"total"`
			Done  int `json:"done"`
		}
		out := make([]item, 0, len(rows))
		for _, b := range rows {
			bo := newBoardOut(b)
			it := item{boardOut: bo}
			if tasks, _, _, err := c.boardTasks(bo); err == nil {
				for _, t := range tasks {
					it.Total++
					if t.Status == "done" || t.Status == "cancelled" {
						it.Done++
					}
				}
			}
			out = append(out, it)
		}
		return map[string]any{"items": out}, nil
	}))
	r.Post("/boards", s.post(func(c *Ctx) (any, error) {
		var b boardBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		pids, err := c.checkBoardProjects(b.ProjectIDs)
		if err != nil {
			return nil, err
		}
		key := strings.ToUpper(strings.TrimSpace(b.Key))
		if key == "" {
			key = boardKey(b.Name)
		}
		if b.Color == "" {
			b.Color = "#6366f1"
		}
		row, err := s.DB.W.CreateBoard(c.R.Context(), store.CreateBoardParams{ID: ids.New(idBoard), WorkspaceID: c.WID(), Name: strings.TrimSpace(b.Name), Key: key, Description: b.Description, Color: b.Color,
			ProjectIds: jsonList(pids), LabelNames: jsonList(cleanNames(b.LabelNames)), CreatedBy: c.P.User.ID})
		return created{newBoardOut(row)}, err
	}))
	r.Get("/boards/{id}", s.get(func(c *Ctx) (any, error) {
		row, err := c.Q().GetBoard(c.R.Context(), store.GetBoardParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Board")
		}
		b := newBoardOut(row)
		tasks, labels, links, err := c.boardTasks(b)
		if err != nil {
			return nil, err
		}
		// Labels are per project; a board shows one label per name and a task's label is that name.
		type boardLabel struct {
			Key   string `json:"key"`
			Name  string `json:"name"`
			Color string `json:"color"`
		}
		seen := map[string]bool{}
		keyOf := map[string]string{}
		var bl []boardLabel
		for _, l := range labels {
			k := strings.ToLower(l.Name)
			keyOf[l.ID] = k
			if !seen[k] {
				seen[k] = true
				bl = append(bl, boardLabel{Key: k, Name: l.Name, Color: l.Color})
			}
		}
		type link struct {
			TaskID string `json:"taskId"`
			Key    string `json:"key"`
		}
		var ll []link
		for _, k := range links {
			ll = append(ll, link{TaskID: k.TaskID, Key: keyOf[k.LabelID]})
		}
		counts, _ := c.Q().TaskCountsInProjects(c.R.Context(), store.TaskCountsInProjectsParams{WorkspaceID: c.WID(), ProjectIds: b.ProjectIDs})
		views, _ := c.Q().ListBoardViews(c.R.Context(), b.ID)
		var projects []map[string]any
		for _, id := range b.ProjectIDs {
			if p, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: id}); err == nil {
				projects = append(projects, map[string]any{"id": p.ID, "name": p.Name, "color": p.Color})
			}
		}
		return map[string]any{"board": b, "projects": nz(projects), "tasks": nz(tasks), "labels": nz(bl), "labelLinks": nz(ll), "counts": nz(counts), "views": nz(views)}, nil
	}))
	r.Patch("/boards/{id}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Name        *string   `json:"name" validate:"omitempty,min=1,max=80"`
			Key         *string   `json:"key" validate:"omitempty,max=6"`
			Description *string   `json:"description" validate:"omitempty,max=1000"`
			Color       *string   `json:"color" validate:"omitempty,max=20"`
			ProjectIDs  *[]string `json:"projectIds"`
			LabelNames  *[]string `json:"labelNames"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		row, err := c.Q().GetBoard(c.R.Context(), store.GetBoardParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Board")
		}
		if b.Name != nil {
			row.Name = strings.TrimSpace(*b.Name)
		}
		if b.Key != nil {
			row.Key = strings.ToUpper(strings.TrimSpace(*b.Key))
		}
		if b.Description != nil {
			row.Description = *b.Description
		}
		if b.Color != nil {
			row.Color = *b.Color
		}
		if b.ProjectIDs != nil {
			pids, err := c.checkBoardProjects(*b.ProjectIDs)
			if err != nil {
				return nil, err
			}
			row.ProjectIds = jsonList(pids)
		}
		if b.LabelNames != nil {
			row.LabelNames = jsonList(cleanNames(*b.LabelNames))
		}
		out, err := s.DB.W.UpdateBoard(c.R.Context(), store.UpdateBoardParams{Name: row.Name, Key: row.Key, Description: row.Description, Color: row.Color, ProjectIds: row.ProjectIds, LabelNames: row.LabelNames, WorkspaceID: c.WID(), ID: row.ID})
		return newBoardOut(out), err
	}))
	r.Delete("/boards/{id}", s.get(func(c *Ctx) (any, error) {
		if n, _ := s.DB.W.DeleteBoard(c.R.Context(), store.DeleteBoardParams{WorkspaceID: c.WID(), ID: c.Param("id")}); n == 0 {
			return nil, apperr.NotFound("Board")
		}
		return noContent{}, nil
	}))

	// Labels of a board act on every project it covers, matched by name.
	forLabels := func(c *Ctx, fn func(l store.TaskLabel) error, name string) error {
		row, err := c.Q().GetBoard(c.R.Context(), store.GetBoardParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return apperr.NotFound("Board")
		}
		labels, _ := c.Q().ListLabelsInProjects(c.R.Context(), decodeList(row.ProjectIds))
		for _, l := range labels {
			if strings.EqualFold(l.Name, name) {
				if err := fn(l); err != nil {
					return err
				}
			}
		}
		return nil
	}
	r.Post("/boards/{id}/labels", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Name  string `json:"name" validate:"required,min=1,max=40"`
			Color string `json:"color" validate:"omitempty,max=20"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		row, err := c.Q().GetBoard(c.R.Context(), store.GetBoardParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Board")
		}
		if b.Color == "" {
			b.Color = "#6366f1"
		}
		existing, _ := c.Q().ListLabelsInProjects(c.R.Context(), decodeList(row.ProjectIds))
		have := map[string]bool{}
		for _, l := range existing {
			if strings.EqualFold(l.Name, b.Name) {
				have[l.ProjectID] = true
			}
		}
		for _, pid := range decodeList(row.ProjectIds) {
			if !have[pid] {
				if _, err := s.DB.W.CreateLabel(c.R.Context(), store.CreateLabelParams{ID: ids.New(idLabel), WorkspaceID: c.WID(), ProjectID: pid, Name: strings.TrimSpace(b.Name), Color: b.Color}); err != nil {
					return nil, err
				}
			}
		}
		return created{map[string]any{"name": strings.TrimSpace(b.Name), "color": b.Color}}, nil
	}))
	r.Patch("/boards/{id}/labels/{name}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Name  *string `json:"name" validate:"omitempty,min=1,max=40"`
			Color *string `json:"color" validate:"omitempty,max=20"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		err := forLabels(c, func(l store.TaskLabel) error {
			if b.Name != nil {
				l.Name = strings.TrimSpace(*b.Name)
			}
			if b.Color != nil {
				l.Color = *b.Color
			}
			_, err := s.DB.W.UpdateLabel(c.R.Context(), store.UpdateLabelParams{Name: l.Name, Color: l.Color, WorkspaceID: c.WID(), ID: l.ID})
			return err
		}, c.Param("name"))
		return map[string]any{"ok": true}, err
	}))
	r.Delete("/boards/{id}/labels/{name}", s.get(func(c *Ctx) (any, error) {
		err := forLabels(c, func(l store.TaskLabel) error {
			_, err := s.DB.W.DeleteLabel(c.R.Context(), store.DeleteLabelParams{WorkspaceID: c.WID(), ID: l.ID})
			return err
		}, c.Param("name"))
		return noContent{}, err
	}))
	r.Post("/boards/{id}/views", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Name   string          `json:"name" validate:"required,min=1,max=60"`
			Type   string          `json:"type" validate:"required,oneof=board list table timeline calendar"`
			Config json.RawMessage `json:"config"`
			Shared *bool           `json:"shared"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		row, err := c.Q().GetBoard(c.R.Context(), store.GetBoardParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Board")
		}
		cfg := string(b.Config)
		if cfg == "" || !json.Valid(b.Config) {
			cfg = "{}"
		}
		shared := int64(1)
		if b.Shared != nil && !*b.Shared {
			shared = 0
		}
		v, err := s.DB.W.CreateBoardView(c.R.Context(), store.CreateBoardViewParams{ID: ids.New(idView), WorkspaceID: c.WID(), BoardID: row.ID, Name: strings.TrimSpace(b.Name), Type: b.Type, Config: cfg, Shared: shared, OwnerID: c.P.User.ID, BoardID_2: row.ID})
		return created{v}, err
	}))
}

func jsonList(v []string) string {
	b, _ := json.Marshal(v)
	return string(b)
}
