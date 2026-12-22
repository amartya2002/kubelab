package api

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
)

func (c *Ctx) checkDirectory(dir string) error {
	if dir != "" && !filepath.IsAbs(dir) {
		return apperr.Field("directory", "must be an absolute path")
	}
	return nil
}

// uniqueIDs de-duplicates and verifies IDs refer to non-archived employees of this workspace.
func (c *Ctx) checkEmployees(idsIn []string) ([]string, error) {
	idsIn = uniq(idsIn)
	if len(idsIn) == 0 {
		return idsIn, nil
	}
	rows, err := c.Q().ListEmployeesByIDs(c.R.Context(), store.ListEmployeesByIDsParams{WorkspaceID: c.WID(), Ids: idsIn})
	if err != nil {
		return nil, err
	}
	if len(rows) != len(idsIn) {
		return nil, apperr.Invalid("One or more employees do not exist in this workspace.")
	}
	return idsIn, nil
}

func (c *Ctx) checkTeams(idsIn []string) ([]string, error) {
	idsIn = uniq(idsIn)
	for _, id := range idsIn {
		if _, err := c.Q().GetTeam(c.R.Context(), store.GetTeamParams{WorkspaceID: c.WID(), ID: id}); err != nil {
			return nil, apperr.Invalid("One or more teams do not exist in this workspace.")
		}
	}
	return idsIn, nil
}

func (c *Ctx) checkProjects(idsIn []string) ([]string, error) {
	idsIn = uniq(idsIn)
	for _, id := range idsIn {
		if _, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: id}); err != nil {
			return nil, apperr.Invalid("One or more projects do not exist in this workspace.")
		}
	}
	return idsIn, nil
}

func uniq(in []string) []string {
	seen := map[string]bool{}
	out := []string{}
	for _, s := range in {
		if s != "" && !seen[s] {
			seen[s] = true
			out = append(out, s)
		}
	}
	return out
}

func (s *Server) mountProjects(r chi.Router) {
	r.Get("/projects", s.get(func(c *Ctx) (any, error) {
		limit, offset := c.Page()
		inc := int64(0)
		if c.Query("includeArchived") == "true" {
			inc = 1
		}
		q, status := c.Query("q"), c.Query("status")
		rows, err := c.Q().ListProjects(c.R.Context(), store.ListProjectsParams{WorkspaceID: c.WID(), IncludeArchived: inc, Status: status, Q: q, Lim: limit, Off: offset})
		if err != nil {
			return nil, err
		}
		total, err := c.Q().CountProjects(c.R.Context(), store.CountProjectsParams{WorkspaceID: c.WID(), IncludeArchived: inc, Status: status, Q: q})
		return paged(rows, total, limit, offset), err
	}))
	r.Post("/projects", s.post(s.createProject))
	r.Get("/projects/{id}", s.get(s.projectDetail))
	r.Patch("/projects/{id}", s.act(s.updateProject))
	r.Post("/projects/{id}/archive", s.act(func(c *Ctx) (any, error) { return s.setArchived(c, true) }))
	r.Post("/projects/{id}/unarchive", s.act(func(c *Ctx) (any, error) { return s.setArchived(c, false) }))
	r.Delete("/projects/{id}", s.get(func(c *Ctx) (any, error) {
		p, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Project")
		}
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			if _, err := tx.Q.DeleteProject(c.R.Context(), store.DeleteProjectParams{WorkspaceID: c.WID(), ID: p.ID}); err != nil {
				return err
			}
			return c.emit(tx, "project.deleted", "", "Project deleted: "+p.Name, map[string]any{"id": p.ID, "name": p.Name})
		})
		return noContent{}, err
	}))
	r.Put("/projects/{id}/assignments", s.act(s.assignProject))
	r.Post("/projects/{id}/open", s.act(s.openProject))
}

type projectBody struct {
	Name        string  `json:"name" validate:"required,min=1,max=120"`
	Description string  `json:"description" validate:"max=2000"`
	Status      string  `json:"status" validate:"omitempty,oneof=planning active paused completed"`
	Directory   string  `json:"directory" validate:"max=1000"`
	Color       string  `json:"color" validate:"omitempty,max=20"`
	Kind        string  `json:"kind" validate:"omitempty,oneof=software marketing business operations other"`
	Provider    string  `json:"provider" validate:"omitempty,oneof=mock claude-code codex opencode"`
	Model       string  `json:"model" validate:"omitempty,max=80"`
	Effort      string  `json:"effort" validate:"omitempty,oneof=low medium high xhigh max ultra"`
	ParentID    *string `json:"parentId"`
}

func (s *Server) createProject(c *Ctx) (any, error) {
	var b projectBody
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	if err := c.checkDirectory(b.Directory); err != nil {
		return nil, err
	}
	if b.Status == "" {
		b.Status = "active"
	}
	if b.Color == "" {
		b.Color = "#6366f1"
	}
	if b.Kind == "" {
		b.Kind = "software"
	}
	if err := checkExecConfig(b.Provider, b.Model, b.Effort); err != nil {
		return nil, err
	}
	var p store.Project
	err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
		var err error
		if b.ParentID != nil {
			if _, err := tx.Q.GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: *b.ParentID}); err != nil {
				return apperr.Invalid("Parent project does not exist.")
			}
		}
		p, err = tx.Q.CreateProject(c.R.Context(), store.CreateProjectParams{ID: ids.New(ids.Project), WorkspaceID: c.WID(), Name: strings.TrimSpace(b.Name),
			Description: b.Description, Status: b.Status, Directory: b.Directory, Color: b.Color, Kind: b.Kind, Provider: b.Provider, Model: b.Model, Effort: b.Effort, CreatedBy: c.P.User.ID, ParentID: b.ParentID})
		if err != nil {
			return err
		}
		return c.emit(tx, "project.created", p.ID, "Project created: "+p.Name, p)
	})
	return created{p}, err
}

func (s *Server) projectDetail(c *Ctx) (any, error) {
	ctx := c.R.Context()
	p, err := c.Q().GetProject(ctx, store.GetProjectParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Project")
	}
	teams, _ := c.Q().ListProjectTeams(ctx, p.ID)
	emps, _ := c.Q().ListProjectEmployees(ctx, store.ListProjectEmployeesParams{WorkspaceID: c.WID(), ProjectID: p.ID})
	direct, _ := c.Q().ListProjectDirectEmployeeIDs(ctx, p.ID)
	rows, _ := c.Q().ListProjects(ctx, store.ListProjectsParams{WorkspaceID: c.WID(), IncludeArchived: 1, Q: p.Name, Lim: 50})
	var stats any
	for _, row := range rows {
		if row.ID == p.ID {
			stats = map[string]any{"taskTotal": row.TaskTotal, "taskDone": row.TaskDone, "conversationCount": row.ConversationCount, "employeeCount": row.EmployeeCount}
		}
	}
	return map[string]any{"project": p, "teams": nz(teams), "employees": nz(emps), "directEmployeeIds": nz(direct), "stats": stats}, nil
}

func (s *Server) updateProject(c *Ctx) (any, error) {
	var b struct {
		Name        *string `json:"name" validate:"omitempty,min=1,max=120"`
		Description *string `json:"description" validate:"omitempty,max=2000"`
		Status      *string `json:"status" validate:"omitempty,oneof=planning active paused completed"`
		Directory   *string `json:"directory" validate:"omitempty,max=1000"`
		Color       *string `json:"color" validate:"omitempty,max=20"`
		Kind        *string `json:"kind" validate:"omitempty,oneof=software marketing business operations other"`
		Provider    *string `json:"provider" validate:"omitempty,oneof=mock claude-code codex opencode"`
		Model       *string `json:"model" validate:"omitempty,max=80"`
		Effort      *string `json:"effort" validate:"omitempty,oneof=low medium high xhigh max ultra"`
		ClearConfig bool    `json:"clearConfig"`
		// RawMessage distinguishes an omitted parentId from explicit null (move to root).
		ParentID *json.RawMessage `json:"parentId"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	p, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Project")
	}
	if b.Name != nil {
		p.Name = strings.TrimSpace(*b.Name)
	}
	if b.Description != nil {
		p.Description = *b.Description
	}
	if b.Status != nil && p.ArchivedAt == nil {
		p.Status = *b.Status
	}
	if b.Directory != nil {
		if err := c.checkDirectory(*b.Directory); err != nil {
			return nil, err
		}
		p.Directory = *b.Directory
	}
	if b.Color != nil {
		p.Color = *b.Color
	}
	if b.Kind != nil {
		p.Kind = *b.Kind
	}
	if b.ParentID != nil {
		var parentID *string
		if err := json.Unmarshal(*b.ParentID, &parentID); err != nil {
			return nil, apperr.Field("parentId", "must be a project ID or null")
		}
		if parentID != nil {
			if *parentID == p.ID {
				return nil, apperr.Invalid("A project cannot be its own parent.")
			}
			seen := map[string]bool{p.ID: true}
			for id := parentID; id != nil && *id != ""; {
				if seen[*id] {
					return nil, apperr.Invalid("Project hierarchy cannot contain a cycle.")
				}
				seen[*id] = true
				parent, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: *id})
				if err != nil {
					return nil, apperr.Invalid("Parent project does not exist.")
				}
				id = parent.ParentID
			}
		}
		p.ParentID = parentID
	}
	if b.ClearConfig {
		p.Provider, p.Model, p.Effort = "", "", ""
	}
	if b.Provider != nil {
		if *b.Provider != p.Provider && b.Model == nil {
			p.Model = ""
		}
		p.Provider = *b.Provider
	}
	if b.Model != nil {
		p.Model = *b.Model
	}
	if b.Effort != nil {
		p.Effort = *b.Effort
	}
	if p.Provider != "" {
		if p.Provider, p.Model, _, err = normalizeProvider(p.Provider, p.Model, ""); err != nil {
			return nil, err
		}
	}
	return s.saveProject(c, p, "project.updated", "Project updated: ")
}

func (s *Server) saveProject(c *Ctx, p store.Project, typ, prefix string) (any, error) {
	var out store.Project
	err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
		var err error
		out, err = tx.Q.UpdateProject(c.R.Context(), store.UpdateProjectParams{Name: p.Name, Description: p.Description, Status: p.Status, Directory: p.Directory,
			Color: p.Color, Kind: p.Kind, Provider: p.Provider, Model: p.Model, Effort: p.Effort, ParentID: p.ParentID, ArchivedAt: p.ArchivedAt, WorkspaceID: c.WID(), ID: p.ID})
		if err != nil {
			return err
		}
		return c.emit(tx, typ, p.ID, prefix+p.Name, out)
	})
	return out, err
}

func (s *Server) setArchived(c *Ctx, archive bool) (any, error) {
	p, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Project")
	}
	if archive {
		now := ids.Now()
		p.ArchivedAt, p.Status = &now, "archived"
		return s.saveProject(c, p, "project.archived", "Project archived: ")
	}
	p.ArchivedAt, p.Status = nil, "active"
	return s.saveProject(c, p, "project.restored", "Project restored: ")
}

func (s *Server) assignProject(c *Ctx) (any, error) {
	var b struct {
		TeamIDs     []string `json:"teamIds"`
		EmployeeIDs []string `json:"employeeIds"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	p, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Project")
	}
	teamIDs, err := c.checkTeams(b.TeamIDs)
	if err != nil {
		return nil, err
	}
	empIDs, err := c.checkEmployees(b.EmployeeIDs)
	if err != nil {
		return nil, err
	}
	err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
		ctx := c.R.Context()
		if err := tx.Q.ClearProjectTeams(ctx, p.ID); err != nil {
			return err
		}
		if err := tx.Q.ClearProjectEmployees(ctx, p.ID); err != nil {
			return err
		}
		for _, id := range teamIDs {
			if err := tx.Q.AddProjectTeam(ctx, store.AddProjectTeamParams{ProjectID: p.ID, TeamID: id}); err != nil {
				return err
			}
		}
		for _, id := range empIDs {
			if err := tx.Q.AddProjectEmployee(ctx, store.AddProjectEmployeeParams{ProjectID: p.ID, EmployeeID: id}); err != nil {
				return err
			}
		}
		return c.emit(tx, "project.assignments_changed", p.ID, fmt.Sprintf("Project team updated: %s (%d teams, %d employees)", p.Name, len(teamIDs), len(empIDs)), p)
	})
	if err != nil {
		return nil, err
	}
	return s.projectDetail(c)
}

// editor launch -------------------------------------------------------------------------------

type editorSpec struct {
	id, name, bin, macApp string
}

var editors = []editorSpec{
	{"vscode", "VS Code", "code", "Visual Studio Code"},
	{"cursor", "Cursor", "cursor", "Cursor"},
	{"zed", "Zed", "zed", "Zed"},
}

func shellQuote(s string) string {
	if strings.ContainsAny(s, " \t'\"$`\\") {
		return "'" + strings.ReplaceAll(s, "'", `'\''`) + "'"
	}
	return s
}

func (s *Server) openProject(c *Ctx) (any, error) {
	var b struct {
		Editor string `json:"editor" validate:"omitempty,oneof=vscode cursor zed"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	p, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, apperr.NotFound("Project")
	}
	if b.Editor == "" {
		b.Editor = s.Settings(c.R.Context()).DefaultEditor
	}
	var ed editorSpec
	for _, e := range editors {
		if e.id == b.Editor {
			ed = e
		}
	}
	command := ed.bin + " " + shellQuote(p.Directory)
	fallback := func(msg string) error {
		e := apperr.New(422, "EDITOR_UNAVAILABLE", msg)
		e.Details = map[string]any{"command": command, "directory": p.Directory, "editor": ed.name}
		return e
	}
	if p.Directory == "" {
		return nil, fallback("This project has no directory configured. Set one in the project settings.")
	}
	info, err := os.Stat(p.Directory)
	if err != nil || !info.IsDir() {
		return nil, fallback("The directory " + p.Directory + " does not exist on this machine.")
	}
	var cmd *exec.Cmd
	if bin, err := exec.LookPath(ed.bin); err == nil {
		cmd = exec.Command(bin, p.Directory)
	} else if runtime.GOOS == "darwin" {
		if _, err := exec.LookPath("open"); err == nil && macAppExists(ed.macApp) {
			cmd = exec.Command("open", "-a", ed.macApp, p.Directory)
			command = fmt.Sprintf("open -a %q %s", ed.macApp, shellQuote(p.Directory))
		}
	}
	if cmd == nil {
		return nil, fallback(fmt.Sprintf("%s's command-line launcher %q was not found on PATH.", ed.name, ed.bin))
	}
	if err := cmd.Start(); err != nil {
		return nil, fallback("Could not start " + ed.name + ": " + err.Error())
	}
	go func() { _ = cmd.Wait() }()
	_ = time.Now
	return map[string]any{"ok": true, "editor": ed.name, "command": command}, nil
}

func macAppExists(name string) bool {
	for _, dir := range []string{"/Applications", filepath.Join(os.Getenv("HOME"), "Applications")} {
		if _, err := os.Stat(filepath.Join(dir, name+".app")); err == nil {
			return true
		}
	}
	return false
}
