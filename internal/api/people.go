package api

import (
	"encoding/json"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
)

// teams -----------------------------------------------------------------------------------------

type teamBody struct {
	Name             string  `json:"name" validate:"required,min=1,max=100"`
	Description      string  `json:"description" validate:"max=1000"`
	Responsibilities string  `json:"responsibilities" validate:"max=2000"`
	ParentID         *string `json:"parentId"`
}

// checkTeamParent keeps a team's parent inside its workspace and prevents hierarchy loops.
func (c *Ctx) checkTeamParent(team store.Team, parentID *string) (*string, error) {
	if parentID == nil {
		return nil, nil
	}
	if *parentID == "" {
		return nil, apperr.Field("parentId", "must be a team ID or null")
	}
	seen := map[string]bool{team.ID: true}
	for id := *parentID; id != ""; {
		if seen[id] {
			return nil, apperr.Field("parentId", "would create a team hierarchy loop")
		}
		seen[id] = true
		parent, err := c.Q().GetTeam(c.R.Context(), store.GetTeamParams{WorkspaceID: c.WID(), ID: id})
		if err != nil {
			return nil, apperr.Field("parentId", "parent team does not exist")
		}
		if parent.ParentID == nil {
			break
		}
		id = *parent.ParentID
	}
	return parentID, nil
}

func (s *Server) mountTeams(r chi.Router) {
	r.Get("/teams", s.get(func(c *Ctx) (any, error) {
		rows, err := c.Q().ListTeams(c.R.Context(), c.WID())
		return map[string]any{"items": nz(rows)}, err
	}))
	r.Post("/teams", s.post(func(c *Ctx) (any, error) {
		var b teamBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		var t store.Team
		err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			if b.ParentID != nil {
				if *b.ParentID == "" {
					return apperr.Field("parentId", "must be a team ID or null")
				}
				if _, err := tx.Q.GetTeam(c.R.Context(), store.GetTeamParams{WorkspaceID: c.WID(), ID: *b.ParentID}); err != nil {
					return apperr.Invalid("Parent team does not exist.")
				}
			}
			t, err = tx.Q.CreateTeam(c.R.Context(), store.CreateTeamParams{ID: ids.New(ids.Team), WorkspaceID: c.WID(), Name: strings.TrimSpace(b.Name), Description: b.Description, Responsibilities: b.Responsibilities, ParentID: b.ParentID})
			if err != nil {
				return err
			}
			return c.emit(tx, "team.created", "", "Team created: "+t.Name, t)
		})
		return created{t}, err
	}))
	r.Get("/teams/{id}", s.get(func(c *Ctx) (any, error) {
		t, err := c.Q().GetTeam(c.R.Context(), store.GetTeamParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Team")
		}
		m, _ := c.Q().ListTeamMembers(c.R.Context(), t.ID)
		p, _ := c.Q().ListTeamProjects(c.R.Context(), t.ID)
		return map[string]any{"team": t, "members": nz(m), "projects": nz(p)}, nil
	}))
	r.Patch("/teams/{id}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Name             *string `json:"name" validate:"omitempty,min=1,max=100"`
			Description      *string `json:"description" validate:"omitempty,max=1000"`
			Responsibilities *string `json:"responsibilities" validate:"omitempty,max=2000"`
			// RawMessage distinguishes an omitted parentId from explicit null (move to root).
			ParentID json.RawMessage `json:"parentId"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		t, err := c.Q().GetTeam(c.R.Context(), store.GetTeamParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Team")
		}
		if b.Name != nil {
			t.Name = strings.TrimSpace(*b.Name)
		}
		if b.Description != nil {
			t.Description = *b.Description
		}
		if b.Responsibilities != nil {
			t.Responsibilities = *b.Responsibilities
		}
		if b.ParentID != nil {
			var parentID *string
			if err := json.Unmarshal(b.ParentID, &parentID); err != nil {
				return nil, apperr.Field("parentId", "must be a team ID or null")
			}
			parentID, err = c.checkTeamParent(t, parentID)
			if err != nil {
				return nil, err
			}
			t.ParentID = parentID
		}
		var out store.Team
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			out, err = tx.Q.UpdateTeam(c.R.Context(), store.UpdateTeamParams{Name: t.Name, Description: t.Description, Responsibilities: t.Responsibilities, ParentID: t.ParentID, WorkspaceID: c.WID(), ID: t.ID})
			if err != nil {
				return err
			}
			return c.emit(tx, "team.updated", "", "Team updated: "+out.Name, out)
		})
		return out, err
	}))
	r.Delete("/teams/{id}", s.get(func(c *Ctx) (any, error) {
		t, err := c.Q().GetTeam(c.R.Context(), store.GetTeamParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Team")
		}
		teams, err := c.Q().ListTeams(c.R.Context(), c.WID())
		if err != nil {
			return nil, err
		}
		for _, child := range teams {
			if child.ParentID != nil && *child.ParentID == t.ID {
				return nil, apperr.Conflict("Move or delete subteams before deleting this team.")
			}
		}
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			if _, err := tx.Q.DeleteTeam(c.R.Context(), store.DeleteTeamParams{WorkspaceID: c.WID(), ID: t.ID}); err != nil {
				return err
			}
			return c.emit(tx, "team.deleted", "", "Team deleted: "+t.Name, map[string]any{"id": t.ID})
		})
		return noContent{}, err
	}))
	r.Put("/teams/{id}/members", s.act(func(c *Ctx) (any, error) {
		var b struct {
			EmployeeIDs []string `json:"employeeIds"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		t, err := c.Q().GetTeam(c.R.Context(), store.GetTeamParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Team")
		}
		empIDs, err := c.checkEmployees(b.EmployeeIDs)
		if err != nil {
			return nil, err
		}
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			if err := tx.Q.ClearTeamMembers(c.R.Context(), t.ID); err != nil {
				return err
			}
			for _, id := range empIDs {
				if err := tx.Q.AddTeamMember(c.R.Context(), store.AddTeamMemberParams{TeamID: t.ID, EmployeeID: id}); err != nil {
					return err
				}
			}
			return c.emit(tx, "team.members_changed", "", "Team members updated: "+t.Name, t)
		})
		if err != nil {
			return nil, err
		}
		m, _ := c.Q().ListTeamMembers(c.R.Context(), t.ID)
		return map[string]any{"members": nz(m)}, nil
	}))
	r.Put("/teams/{id}/projects", s.act(func(c *Ctx) (any, error) {
		var b struct {
			ProjectIDs []string `json:"projectIds"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		t, err := c.Q().GetTeam(c.R.Context(), store.GetTeamParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Team")
		}
		want, err := c.checkProjects(b.ProjectIDs)
		if err != nil {
			return nil, err
		}
		have, _ := c.Q().ListTeamProjects(c.R.Context(), t.ID)
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			ctx := c.R.Context()
			keep := map[string]bool{}
			for _, id := range want {
				keep[id] = true
			}
			for _, p := range have {
				if !keep[p.ID] {
					if err := removeProjectTeam(ctx, tx, p.ID, t.ID); err != nil {
						return err
					}
				}
			}
			for _, id := range want {
				if err := tx.Q.AddProjectTeam(ctx, store.AddProjectTeamParams{ProjectID: id, TeamID: t.ID}); err != nil {
					return err
				}
			}
			return c.emit(tx, "team.projects_changed", "", "Team projects updated: "+t.Name, t)
		})
		if err != nil {
			return nil, err
		}
		p, _ := c.Q().ListTeamProjects(c.R.Context(), t.ID)
		return map[string]any{"projects": nz(p)}, nil
	}))
}

func removeProjectTeam(ctx contextT, tx *eventsTx, projectID, teamID string) error {
	_, err := tx.Q.RemoveProjectTeam(ctx, store.RemoveProjectTeamParams{ProjectID: projectID, TeamID: teamID})
	return err
}

// employees -------------------------------------------------------------------------------------

type employeeBody struct {
	Name        string `json:"name" validate:"required,min=1,max=60"`
	Role        string `json:"role" validate:"required,min=1,max=80"`
	Bio         string `json:"bio" validate:"max=1000"`
	AvatarColor string `json:"avatarColor" validate:"omitempty,max=20"`
	// Responsibilities and Instructions describe the employee; the provider and model are chosen per project or conversation.
	Responsibilities string `json:"responsibilities" validate:"max=2000"`
	Instructions     string `json:"instructions" validate:"max=4000"`
	CanEditFiles     *bool  `json:"canEditFiles"`
}

func normalizeProvider(provider, model, effort string) (string, string, string, error) {
	if provider == "" {
		provider = "mock"
	}
	p, ok := executor.FindProvider(provider)
	if !ok {
		return "", "", "", apperr.Field("provider", "is not a known provider")
	}
	if model == "" {
		model = p.Models[0].ID
	}
	found := false
	for _, m := range p.Models {
		found = found || m.ID == model
	}
	if !found {
		return "", "", "", apperr.Field("model", "is not a model of "+p.Name)
	}
	if effort == "" {
		effort = "medium"
	}
	return provider, model, effort, nil
}

func (s *Server) mountEmployees(r chi.Router) {
	r.Get("/employees", s.get(func(c *Ctx) (any, error) {
		inc := int64(0)
		if c.Query("includeArchived") == "true" {
			inc = 1
		}
		rows, err := c.Q().ListEmployees(c.R.Context(), store.ListEmployeesParams{WorkspaceID: c.WID(), IncludeArchived: inc, Q: c.Query("q")})
		return map[string]any{"items": nz(rows)}, err
	}))
	r.Post("/employees", s.post(func(c *Ctx) (any, error) {
		var b employeeBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		if b.AvatarColor == "" {
			b.AvatarColor = avatarColor(b.Name)
		}
		var e store.Employee
		canEdit := b.CanEditFiles == nil || *b.CanEditFiles
		err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			e, err = tx.Q.CreateEmployee(c.R.Context(), store.CreateEmployeeParams{ID: ids.New(ids.Employee), WorkspaceID: c.WID(), Name: strings.TrimSpace(b.Name),
				Role: strings.TrimSpace(b.Role), Bio: b.Bio, Responsibilities: b.Responsibilities, Instructions: b.Instructions, CanEditFiles: canEdit, AvatarColor: b.AvatarColor})
			if err != nil {
				return err
			}
			return c.emit(tx, "employee.created", "", "Employee hired: "+e.Name+" ("+e.Role+")", e)
		})
		return created{e}, err
	}))
	r.Get("/employees/{id}", s.get(s.employeeDetail))
	r.Patch("/employees/{id}", s.act(s.updateEmployee))
	r.Delete("/employees/{id}", s.get(func(c *Ctx) (any, error) {
		e, err := c.Q().GetEmployee(c.R.Context(), store.GetEmployeeParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Employee")
		}
		if e.Status == "working" || e.Status == "blocked" {
			return nil, apperr.Conflict(e.Name + " is working right now. Wait for them to finish or cancel their execution first.")
		}
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			if _, err := tx.Q.DeleteEmployee(c.R.Context(), store.DeleteEmployeeParams{WorkspaceID: c.WID(), ID: e.ID}); err != nil {
				return err
			}
			return c.emit(tx, "employee.deleted", "", "Employee deleted: "+e.Name, map[string]any{"id": e.ID})
		})
		return map[string]any{"ok": true}, err
	}))
	r.Post("/employees/{id}/archive", s.act(func(c *Ctx) (any, error) { return s.archiveEmployee(c, true) }))
	r.Post("/employees/{id}/unarchive", s.act(func(c *Ctx) (any, error) { return s.archiveEmployee(c, false) }))
	r.Put("/employees/{id}/assignments", s.act(s.assignEmployee))
}

var palette = []string{"#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#a855f7", "#14b8a6", "#ec4899"}

func avatarColor(name string) string {
	h := 0
	for _, ch := range name {
		h = h*31 + int(ch)
	}
	if h < 0 {
		h = -h
	}
	return palette[h%len(palette)]
}

func (s *Server) employeeDetail(c *Ctx) (any, error) {
	ctx := c.R.Context()
	e, err := c.Q().GetEmployee(ctx, store.GetEmployeeParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Employee")
	}
	teams, _ := c.Q().ListEmployeeTeams(ctx, e.ID)
	projects, _ := c.Q().ListEmployeeProjects(ctx, store.ListEmployeeProjectsParams{WorkspaceID: c.WID(), EmployeeID: e.ID})
	execs, _ := c.Q().ListEmployeeExecutions(ctx, store.ListEmployeeExecutionsParams{EmployeeID: e.ID, Limit: 10})
	var task any
	if e.CurrentTaskID != nil {
		if t, err := c.Q().GetTask(ctx, store.GetTaskParams{WorkspaceID: c.WID(), ID: *e.CurrentTaskID}); err == nil {
			task = t
		}
	}
	return map[string]any{"employee": e, "teams": nz(teams), "projects": nz(projects), "currentTask": task, "recentExecutions": nz(execs)}, nil
}

func (s *Server) updateEmployee(c *Ctx) (any, error) {
	var b struct {
		Name             *string `json:"name" validate:"omitempty,min=1,max=60"`
		Role             *string `json:"role" validate:"omitempty,min=1,max=80"`
		Bio              *string `json:"bio" validate:"omitempty,max=1000"`
		AvatarColor      *string `json:"avatarColor" validate:"omitempty,max=20"`
		Responsibilities *string `json:"responsibilities" validate:"omitempty,max=2000"`
		Instructions     *string `json:"instructions" validate:"omitempty,max=4000"`
		CanEditFiles     *bool   `json:"canEditFiles"`
		Status           *string `json:"status" validate:"omitempty,oneof=idle offline"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	e, err := c.Q().GetEmployee(c.R.Context(), store.GetEmployeeParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Employee")
	}
	if b.Name != nil {
		e.Name = strings.TrimSpace(*b.Name)
	}
	if b.Role != nil {
		e.Role = strings.TrimSpace(*b.Role)
	}
	if b.Bio != nil {
		e.Bio = *b.Bio
	}
	if b.AvatarColor != nil {
		e.AvatarColor = *b.AvatarColor
	}
	if b.Responsibilities != nil {
		e.Responsibilities = *b.Responsibilities
	}
	if b.Instructions != nil {
		e.Instructions = *b.Instructions
	}
	if b.CanEditFiles != nil {
		e.CanEditFiles = *b.CanEditFiles
	}
	if b.Status != nil { // availability toggle: only idle <-> offline, never while working
		if e.Status == "working" || e.Status == "blocked" {
			return nil, apperr.Conflict(e.Name + " is working right now.")
		}
		e.Status = *b.Status
	}
	return s.saveEmployee(c, e, "employee.updated", "Employee updated: ")
}

func (s *Server) saveEmployee(c *Ctx, e store.Employee, typ, prefix string) (any, error) {
	var out store.Employee
	err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
		var err error
		out, err = tx.Q.UpdateEmployee(c.R.Context(), store.UpdateEmployeeParams{Name: e.Name, Role: e.Role, Bio: e.Bio, Responsibilities: e.Responsibilities, Instructions: e.Instructions,
			CanEditFiles: e.CanEditFiles, AvatarColor: e.AvatarColor, ArchivedAt: e.ArchivedAt, WorkspaceID: c.WID(), ID: e.ID})
		if err != nil {
			return err
		}
		if out.Status != e.Status { // availability change (idle <-> offline)
			if out, err = tx.Q.SetEmployeeStatus(c.R.Context(), store.SetEmployeeStatusParams{Status: e.Status, CurrentTaskID: out.CurrentTaskID, ID: e.ID}); err != nil {
				return err
			}
			if _, err = tx.Emit(events.New{WorkspaceID: c.WID(), Type: events.EmployeeStatus, EmployeeID: e.ID, Summary: out.Name + " is now " + out.Status, Payload: out}); err != nil {
				return err
			}
		}
		return c.emit(tx, typ, "", prefix+out.Name, out)
	})
	return out, err
}

func (s *Server) archiveEmployee(c *Ctx, archive bool) (any, error) {
	e, err := c.Q().GetEmployee(c.R.Context(), store.GetEmployeeParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Employee")
	}
	if archive {
		if e.Status == "working" || e.Status == "blocked" {
			return nil, apperr.Conflict(e.Name + " is working right now. Wait for them to finish or cancel their execution first.")
		}
		now := ids.Now()
		e.ArchivedAt = &now
		return s.saveEmployee(c, e, "employee.archived", "Employee archived: ")
	}
	e.ArchivedAt = nil
	return s.saveEmployee(c, e, "employee.restored", "Employee restored: ")
}

func (s *Server) assignEmployee(c *Ctx) (any, error) {
	var b struct {
		TeamIDs    []string `json:"teamIds"`
		ProjectIDs []string `json:"projectIds"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	e, err := c.Q().GetEmployee(c.R.Context(), store.GetEmployeeParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Employee")
	}
	teamIDs, err := c.checkTeams(b.TeamIDs)
	if err != nil {
		return nil, err
	}
	projIDs, err := c.checkProjects(b.ProjectIDs)
	if err != nil {
		return nil, err
	}
	haveTeams, _ := c.Q().ListEmployeeTeams(c.R.Context(), e.ID)
	haveProjs, _ := c.Q().ListEmployeeProjects(c.R.Context(), store.ListEmployeeProjectsParams{WorkspaceID: c.WID(), EmployeeID: e.ID})
	err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
		ctx := c.R.Context()
		wantT, wantP := set(teamIDs), set(projIDs)
		for _, t := range haveTeams {
			if !wantT[t.ID] {
				if err := tx.Q.RemoveTeamMember(ctx, store.RemoveTeamMemberParams{TeamID: t.ID, EmployeeID: e.ID}); err != nil {
					return err
				}
			}
		}
		for _, id := range teamIDs {
			if err := tx.Q.AddTeamMember(ctx, store.AddTeamMemberParams{TeamID: id, EmployeeID: e.ID}); err != nil {
				return err
			}
		}
		for _, p := range haveProjs {
			if !wantP[p.ID] {
				if err := tx.Q.RemoveProjectEmployee(ctx, store.RemoveProjectEmployeeParams{ProjectID: p.ID, EmployeeID: e.ID}); err != nil {
					return err
				}
			}
		}
		for _, id := range projIDs {
			if err := tx.Q.AddProjectEmployee(ctx, store.AddProjectEmployeeParams{ProjectID: id, EmployeeID: e.ID}); err != nil {
				return err
			}
		}
		return c.emit(tx, "employee.assignments_changed", "", "Assignments updated: "+e.Name, e)
	})
	if err != nil {
		return nil, err
	}
	return s.employeeDetail(c)
}

func set(in []string) map[string]bool {
	m := map[string]bool{}
	for _, s := range in {
		m[s] = true
	}
	return m
}
