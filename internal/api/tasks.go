package api

import (
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
)

func (c *Ctx) checkAssignee(id string) (*string, error) {
	if id == "" {
		return nil, nil
	}
	if _, err := c.Q().GetEmployee(c.R.Context(), store.GetEmployeeParams{WorkspaceID: c.WID(), ID: id}); err != nil {
		return nil, apperr.Field("assigneeId", "is not an employee of this workspace")
	}
	return &id, nil
}

func (s *Server) mountTasks(r chi.Router) {
	r.Get("/tasks", s.get(func(c *Ctx) (any, error) {
		limit, offset := c.Page()
		a := store.ListTasksParams{WorkspaceID: c.WID(), ProjectID: c.Query("projectId"), AssigneeID: c.Query("assigneeId"), Status: c.Query("status"), Q: c.Query("q"), Lim: limit, Off: offset}
		rows, err := c.Q().ListTasks(c.R.Context(), a)
		if err != nil {
			return nil, err
		}
		total, err := c.Q().CountTasks(c.R.Context(), store.CountTasksParams{WorkspaceID: a.WorkspaceID, ProjectID: a.ProjectID, AssigneeID: a.AssigneeID, Status: a.Status, Q: a.Q})
		return paged(rows, total, limit, offset), err
	}))
	r.Get("/tasks/dependencies", s.get(func(c *Ctx) (any, error) {
		rows, err := c.Q().ListAllDependencyEdges(c.R.Context(), c.WID())
		return map[string]any{"items": nz(rows)}, err
	}))
	r.Post("/tasks", s.post(s.createTask))
	r.Get("/tasks/{id}", s.get(s.taskDetail))
	r.Patch("/tasks/{id}", s.act(s.updateTask))
	r.Delete("/tasks/{id}", s.get(func(c *Ctx) (any, error) {
		t, err := c.Q().GetTask(c.R.Context(), store.GetTaskParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Task")
		}
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			if _, err := tx.Q.DeleteTask(c.R.Context(), store.DeleteTaskParams{WorkspaceID: c.WID(), ID: t.ID}); err != nil {
				return err
			}
			_, err := tx.Emit(events.New{WorkspaceID: c.WID(), Type: events.TaskDeleted, ProjectID: t.ProjectID, TaskID: t.ID, ActorType: "user", ActorID: c.P.User.ID,
				Activity: true, Summary: "Task deleted: " + t.Title, Payload: map[string]any{"id": t.ID}})
			return err
		})
		return noContent{}, err
	}))
	r.Put("/tasks/{id}/dependencies", s.act(s.setDependencies))
}

type taskCreate struct {
	ProjectID      string   `json:"projectId" validate:"required"`
	Title          string   `json:"title" validate:"required,min=1,max=200"`
	Description    string   `json:"description" validate:"max=5000"`
	Status         string   `json:"status" validate:"omitempty,oneof=todo in_progress blocked in_review done cancelled"`
	Priority       string   `json:"priority" validate:"omitempty,oneof=low medium high urgent"`
	AssigneeID     string   `json:"assigneeId"`
	DueDate        string   `json:"dueDate" validate:"omitempty,datetime=2006-01-02"`
	DependsOnIDs   []string `json:"dependsOnIds"`
	ConversationID string   `json:"conversationId"`
	StartDate      string   `json:"startDate" validate:"omitempty,datetime=2006-01-02"`
	EstimateMins   int64    `json:"estimateMinutes" validate:"min=0,max=100000"`
	ParentID       string   `json:"parentId"`
	Recurrence     string   `json:"recurrence" validate:"omitempty,oneof=daily weekdays weekly monthly"`
	LabelIDs       []string `json:"labelIds"`
	LabelNames     []string `json:"labelNames"`
}

func (s *Server) createTask(c *Ctx) (any, error) {
	var b taskCreate
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	ctx := c.R.Context()
	if _, err := c.Q().GetProject(ctx, store.GetProjectParams{WorkspaceID: c.WID(), ID: b.ProjectID}); err != nil {
		return nil, apperr.Field("projectId", "is not a project of this workspace")
	}
	assignee, err := c.checkAssignee(b.AssigneeID)
	if err != nil {
		return nil, err
	}
	var conv *string
	if b.ConversationID != "" {
		cv, err := c.Q().GetConversation(ctx, store.GetConversationParams{WorkspaceID: c.WID(), ID: b.ConversationID})
		if err != nil || cv.ProjectID != b.ProjectID {
			return nil, apperr.Field("conversationId", "is not a conversation of this project")
		}
		conv = &b.ConversationID
	}
	if b.Status == "" {
		b.Status = "todo"
	}
	if b.Priority == "" {
		b.Priority = "medium"
	}
	var t store.Task
	err = s.Bus.Tx(ctx, func(tx *eventsTx) error {
		var err error
		t, err = tx.Q.CreateTask(ctx, store.CreateTaskParams{ID: ids.New(ids.Task), WorkspaceID: c.WID(), ProjectID: b.ProjectID, ConversationID: conv, Title: strings.TrimSpace(b.Title),
			Description: b.Description, Status: b.Status, Priority: b.Priority, AssigneeID: assignee, Source: "user", DueDate: b.DueDate, CreatedBy: "user:" + c.P.User.ID})
		if err != nil {
			return err
		}
		if err := s.writeDependencies(c, tx, t, b.DependsOnIDs); err != nil {
			return err
		}
		parent, err := c.checkParent(t, b.ParentID)
		if err != nil {
			return err
		}
		if t, err = tx.Q.UpdateTaskExtras(ctx, store.UpdateTaskExtrasParams{StartDate: b.StartDate, EstimateMinutes: b.EstimateMins, ParentID: parent, Recurrence: b.Recurrence, Position: 0, WorkspaceID: c.WID(), ID: t.ID}); err != nil {
			return err
		}
		if len(b.LabelIDs) > 0 {
			if err := s.writeLabels(c, tx, t, b.LabelIDs); err != nil {
				return err
			}
		}
		if len(b.LabelNames) > 0 {
			if err := s.writeLabelNames(c, tx, t, b.LabelNames); err != nil {
				return err
			}
		}
		_, err = tx.Emit(events.New{WorkspaceID: c.WID(), Type: events.TaskCreated, ProjectID: t.ProjectID, TaskID: t.ID, EmployeeID: str(t.AssigneeID), ActorType: "user",
			ActorID: c.P.User.ID, Activity: true, Summary: "Task created: " + t.Title, Payload: t})
		return err
	})
	return created{t}, err
}

func str(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

func (s *Server) taskDetail(c *Ctx) (any, error) {
	ctx := c.R.Context()
	t, err := c.Q().GetTask(ctx, store.GetTaskParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Task")
	}
	deps, _ := c.Q().ListTaskDependencies(ctx, t.ID)
	dependents, _ := c.Q().ListTaskDependents(ctx, t.ID)
	execs, _ := c.Q().ListTaskExecutions(ctx, &t.ID)
	act, _ := c.Q().ListActivity(ctx, store.ListActivityParams{WorkspaceID: c.WID(), TaskID: t.ID, Lim: 50})
	feed := make([]events.Event, 0, len(act))
	for _, e := range act {
		feed = append(feed, events.FromRow(e))
	}
	var assignee any
	if t.AssigneeID != nil {
		if e, err := c.Q().GetEmployee(ctx, store.GetEmployeeParams{WorkspaceID: c.WID(), ID: *t.AssigneeID}); err == nil {
			assignee = e
		}
	}
	project, _ := c.Q().GetProject(ctx, store.GetProjectParams{WorkspaceID: c.WID(), ID: t.ProjectID})
	labels, _ := c.Q().ListTaskLabels(ctx, t.ID)
	subtasks, _ := c.Q().ListSubtasks(ctx, &t.ID)
	checklist, _ := c.Q().ListChecklist(ctx, t.ID)
	comments, _ := c.Q().ListTaskComments(ctx, t.ID)
	return map[string]any{"labels": nz(labels), "subtasks": nz(subtasks), "checklist": nz(checklist), "comments": nz(comments), "task": t, "project": project, "assignee": assignee, "dependencies": nz(deps), "dependents": nz(dependents), "executions": nz(execs), "activity": feed}, nil
}

func (s *Server) updateTask(c *Ctx) (any, error) {
	var b struct {
		Title       *string   `json:"title" validate:"omitempty,min=1,max=200"`
		Description *string   `json:"description" validate:"omitempty,max=5000"`
		Status      *string   `json:"status" validate:"omitempty,oneof=todo in_progress blocked in_review done failed cancelled"`
		Priority    *string   `json:"priority" validate:"omitempty,oneof=low medium high urgent"`
		AssigneeID  *string   `json:"assigneeId"` // "" unassigns
		DueDate     *string   `json:"dueDate" validate:"omitempty,datetime=2006-01-02"`
		Blocker     *string   `json:"blocker" validate:"omitempty,max=1000"`
		StartDate   *string   `json:"startDate" validate:"omitempty,datetime=2006-01-02"`
		EstimateMin *int64    `json:"estimateMinutes" validate:"omitempty,min=0,max=100000"`
		ParentID    *string   `json:"parentId"` // "" makes it a top-level task
		Recurrence  *string   `json:"recurrence" validate:"omitempty,oneof=daily weekdays weekly monthly"`
		ClearRepeat bool      `json:"clearRecurrence"`
		Position    *float64  `json:"position"`
		LabelIDs    *[]string `json:"labelIds"`
		LabelNames  *[]string `json:"labelNames"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	ctx := c.R.Context()
	t, err := c.Q().GetTask(ctx, store.GetTaskParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Task")
	}
	if b.Title != nil {
		t.Title = strings.TrimSpace(*b.Title)
	}
	if b.Description != nil {
		t.Description = *b.Description
	}
	if b.Priority != nil {
		t.Priority = *b.Priority
	}
	if b.DueDate != nil {
		t.DueDate = *b.DueDate
	}
	if b.Blocker != nil {
		t.Blocker = *b.Blocker
	}
	if b.AssigneeID != nil {
		if t.AssigneeID, err = c.checkAssignee(*b.AssigneeID); err != nil {
			return nil, err
		}
	}
	wasDone := t.Status == "done"
	if b.StartDate != nil {
		t.StartDate = *b.StartDate
	}
	if b.EstimateMin != nil {
		t.EstimateMinutes = *b.EstimateMin
	}
	if b.Recurrence != nil {
		t.Recurrence = *b.Recurrence
	}
	if b.ClearRepeat {
		t.Recurrence = ""
	}
	if b.Position != nil {
		t.Position = *b.Position
	}
	if b.ParentID != nil {
		if t.ParentID, err = c.checkParent(t, *b.ParentID); err != nil {
			return nil, err
		}
	}
	if b.Status != nil {
		t.Status = *b.Status
		if t.Status == "done" {
			if t.CompletedAt == nil {
				now := ids.Now()
				t.CompletedAt = &now
			}
		} else {
			t.CompletedAt = nil
		}
		if t.Status != "blocked" && t.Status != "failed" && b.Blocker == nil {
			t.Blocker = ""
		}
	}
	var out store.Task
	err = s.Bus.Tx(ctx, func(tx *eventsTx) error {
		var err error
		out, err = tx.Q.UpdateTask(ctx, store.UpdateTaskParams{Title: t.Title, Description: t.Description, Status: t.Status, Priority: t.Priority, AssigneeID: t.AssigneeID,
			Blocker: t.Blocker, DueDate: t.DueDate, CompletedAt: t.CompletedAt, WorkspaceID: c.WID(), ID: t.ID})
		if err != nil {
			return err
		}
		if out, err = tx.Q.UpdateTaskExtras(ctx, store.UpdateTaskExtrasParams{StartDate: t.StartDate, EstimateMinutes: t.EstimateMinutes, ParentID: t.ParentID, Recurrence: t.Recurrence, Position: t.Position, WorkspaceID: c.WID(), ID: t.ID}); err != nil {
			return err
		}
		if b.LabelIDs != nil {
			if err := s.writeLabels(c, tx, out, *b.LabelIDs); err != nil {
				return err
			}
		}
		if b.LabelNames != nil {
			if err := s.writeLabelNames(c, tx, out, *b.LabelNames); err != nil {
				return err
			}
		}
		if !wasDone && out.Status == "done" && out.Recurrence != "" {
			if err := s.spawnNextOccurrence(c, tx, out); err != nil {
				return err
			}
		}
		_, err = tx.Emit(events.New{WorkspaceID: c.WID(), Type: events.TaskUpdated, ProjectID: out.ProjectID, TaskID: out.ID, EmployeeID: str(out.AssigneeID), ActorType: "user",
			ActorID: c.P.User.ID, Activity: true, Summary: "Task updated: " + out.Title + " (" + strings.ReplaceAll(out.Status, "_", " ") + ")", Payload: out})
		return err
	})
	return out, err
}

// writeDependencies replaces a task's dependencies after checking workspace membership and cycles.
func (s *Server) writeDependencies(c *Ctx, tx *eventsTx, t store.Task, dependsOn []string) error {
	ctx := c.R.Context()
	dependsOn = uniq(dependsOn)
	for _, id := range dependsOn {
		if id == t.ID {
			return apperr.Field("dependsOnIds", "a task cannot depend on itself")
		}
		d, err := tx.Q.GetTask(ctx, store.GetTaskParams{WorkspaceID: c.WID(), ID: id})
		if err != nil {
			return apperr.Field("dependsOnIds", "contains a task that does not exist in this workspace")
		}
		_ = d
	}
	edges, err := tx.Q.ListAllDependencyEdges(ctx, c.WID())
	if err != nil {
		return err
	}
	graph := map[string][]string{}
	for _, e := range edges {
		if e.TaskID != t.ID {
			graph[e.TaskID] = append(graph[e.TaskID], e.DependsOnTaskID)
		}
	}
	for _, id := range dependsOn { // would id eventually depend on t?
		if reaches(graph, id, t.ID, map[string]bool{}) {
			return apperr.Field("dependsOnIds", "would create a dependency cycle")
		}
	}
	if err := tx.Q.ClearTaskDependencies(ctx, t.ID); err != nil {
		return err
	}
	for _, id := range dependsOn {
		if err := tx.Q.AddTaskDependency(ctx, store.AddTaskDependencyParams{TaskID: t.ID, DependsOnTaskID: id}); err != nil {
			return err
		}
	}
	return nil
}

func reaches(g map[string][]string, from, target string, seen map[string]bool) bool {
	if from == target {
		return true
	}
	if seen[from] {
		return false
	}
	seen[from] = true
	for _, n := range g[from] {
		if reaches(g, n, target, seen) {
			return true
		}
	}
	return false
}

func (s *Server) setDependencies(c *Ctx) (any, error) {
	var b struct {
		DependsOnIDs []string `json:"dependsOnIds"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	t, err := c.Q().GetTask(c.R.Context(), store.GetTaskParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Task")
	}
	err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
		if err := s.writeDependencies(c, tx, t, b.DependsOnIDs); err != nil {
			return err
		}
		_, err := tx.Emit(events.New{WorkspaceID: c.WID(), Type: events.TaskUpdated, ProjectID: t.ProjectID, TaskID: t.ID, ActorType: "user", ActorID: c.P.User.ID,
			Activity: true, Summary: "Dependencies updated: " + t.Title, Payload: t})
		return err
	})
	if err != nil {
		return nil, err
	}
	return s.taskDetail(c)
}

// spawnNextOccurrence creates the next copy of a repeating task when one is completed.
func (s *Server) spawnNextOccurrence(c *Ctx, tx *eventsTx, t store.Task) error {
	ctx := c.R.Context()
	next, err := tx.Q.CreateTask(ctx, store.CreateTaskParams{ID: ids.New(ids.Task), WorkspaceID: c.WID(), ProjectID: t.ProjectID, Title: t.Title, Description: t.Description,
		Status: "todo", Priority: t.Priority, AssigneeID: t.AssigneeID, Source: "user", DueDate: shiftDate(t.DueDate, t.Recurrence), CreatedBy: "user:" + c.P.User.ID})
	if err != nil {
		return err
	}
	next, err = tx.Q.UpdateTaskExtras(ctx, store.UpdateTaskExtrasParams{StartDate: shiftDate(t.StartDate, t.Recurrence), EstimateMinutes: t.EstimateMinutes, ParentID: t.ParentID, Recurrence: t.Recurrence, Position: t.Position, WorkspaceID: c.WID(), ID: next.ID})
	if err != nil {
		return err
	}
	labels, _ := tx.Q.ListTaskLabels(ctx, t.ID)
	for _, l := range labels {
		if err := tx.Q.AddTaskLabel(ctx, store.AddTaskLabelParams{TaskID: next.ID, LabelID: l.ID}); err != nil {
			return err
		}
	}
	return s.emitTask(c, tx, next, "Next repeat created: "+next.Title)
}
