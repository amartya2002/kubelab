package api

import (
	"encoding/json"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// emit records an activity event attributed to the signed-in user.
func (c *Ctx) emit(tx *eventsTx, typ, projectID, summary string, payload any) error {
	_, err := tx.Emit(events.New{WorkspaceID: c.WID(), Type: typ, ProjectID: projectID, ActorType: "user", ActorID: c.P.User.ID, Activity: true, Summary: summary, Payload: payload})
	return err
}

func (s *Server) mountWorkspace(r chi.Router) {
	r.Get("/", s.get(func(c *Ctx) (any, error) { return map[string]any{"workspace": c.WS}, nil }))
	r.Patch("/", s.act(s.updateWorkspace))
	r.Delete("/", s.act(s.deleteWorkspace))
	r.Get("/overview", s.get(s.overview))
	r.Get("/activity", s.get(s.activity))
	r.Get("/providers", s.get(func(c *Ctx) (any, error) {
		ps, err := s.providers(c.R.Context(), c.WID())
		return map[string]any{"providers": ps}, err
	}))
	r.Put("/providers/{pid}", s.act(s.updateProvider))
	r.Get("/usage", s.get(s.usage))
	r.Get("/usage/events", s.get(s.usageEvents))
	r.Get("/demo/scenarios", s.get(func(c *Ctx) (any, error) {
		return map[string]any{"enabled": s.Settings(c.R.Context()).DemoControls, "scenarios": scenarios()}, nil
	}))
	s.mountProjects(r)
	s.mountTeams(r)
	s.mountEmployees(r)
	s.mountTasks(r)
	s.mountBoard(r)
	s.mountConversations(r)
	s.mountArtifacts(r)
	s.mountQuestions(r)
	s.mountLearning(r)
	s.mountClusters(r)
	s.mountLabs(r)
	s.mountSearch(r)
	s.mountActivity(r)
	s.mountContext(r)
	// s.mountCRM(r)
	// s.mountOps(r)
	s.mountAgent(r)
}

func (s *Server) deleteWorkspace(c *Ctx) (any, error) {
	if c.WS.CreatedBy != c.P.User.ID {
		return nil, apperr.Forbidden("Only the workspace owner can delete it.")
	}
	if err := s.DB.W.DeleteWorkspace(c.R.Context(), c.WID()); err != nil {
		return nil, err
	}
	return noContent{}, nil
}

func (s *Server) updateWorkspace(c *Ctx) (any, error) {
	var b struct {
		Name            *string `json:"name" validate:"omitempty,min=1,max=100"`
		Description     *string `json:"description" validate:"omitempty,max=500"`
		DefaultProvider *string `json:"defaultProvider" validate:"omitempty,max=40"`
		DefaultModel    *string `json:"defaultModel" validate:"omitempty,max=80"`
		DefaultEffort   *string `json:"defaultEffort" validate:"omitempty,oneof=low medium high xhigh max ultra"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	ws := *c.WS
	settings := map[string]any{}
	_ = json.Unmarshal(ws.Settings, &settings)
	if b.Name != nil {
		ws.Name = *b.Name
	}
	if b.Description != nil {
		ws.Description = *b.Description
	}
	for k, v := range map[string]*string{"defaultProvider": b.DefaultProvider, "defaultModel": b.DefaultModel, "defaultEffort": b.DefaultEffort} {
		if v != nil {
			settings[k] = *v
		}
	}
	var out store.Workspace
	err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
		var err error
		out, err = tx.Q.UpdateWorkspace(c.R.Context(), store.UpdateWorkspaceParams{Name: ws.Name, Description: ws.Description, Settings: jsonx.Of(settings), ID: ws.ID})
		if err != nil {
			return err
		}
		return c.emit(tx, "workspace.updated", "", "Workspace settings updated", out)
	})
	return map[string]any{"workspace": out}, err
}

func (s *Server) updateProvider(c *Ctx) (any, error) {
	p, ok := executor.FindProvider(c.Param("pid"))
	if !ok {
		return nil, apperr.NotFound("Provider")
	}
	var b struct {
		Enabled        bool   `json:"enabled"`
		DefaultModel   string `json:"defaultModel" validate:"max=80"`
		DefaultEffort  string `json:"defaultEffort" validate:"omitempty,oneof=low medium high xhigh max ultra"`
		ExecutablePath string `json:"executablePath" validate:"max=500"`
	}
	if err := c.Bind(&b); err != nil {
		return nil, err
	}
	if b.DefaultModel != "" {
		found := false
		for _, m := range p.Models {
			found = found || m.ID == b.DefaultModel
		}
		if !found {
			return nil, apperr.Field("defaultModel", "is not a model of "+p.Name)
		}
	}
	_, err := s.DB.W.UpsertProviderConfig(c.R.Context(), store.UpsertProviderConfigParams{WorkspaceID: c.WID(), ProviderID: p.ID, Enabled: b.Enabled,
		DefaultModel: b.DefaultModel, DefaultEffort: b.DefaultEffort, ExecutablePath: b.ExecutablePath})
	if err != nil {
		return nil, err
	}
	ps, err := s.providers(c.R.Context(), c.WID())
	return map[string]any{"providers": ps}, err
}

func (s *Server) overview(c *Ctx) (any, error) {
	ctx, wid := c.R.Context(), c.WID()
	q := c.Q()
	active, err := q.ListProjects(ctx, store.ListProjectsParams{WorkspaceID: wid, Status: "active", Lim: 6})
	if err != nil {
		return nil, err
	}
	totalActive, _ := q.CountProjects(ctx, store.CountProjectsParams{WorkspaceID: wid, Status: "active"})
	attention, _ := q.ListAttentionTasks(ctx, wid)
	blockers, _ := q.ListBlockers(ctx, store.ListBlockersParams{WorkspaceID: wid, Status: "open"})
	working, _ := q.ListWorkingEmployees(ctx, wid)
	emps, _ := q.ListEmployees(ctx, store.ListEmployeesParams{WorkspaceID: wid})
	stats, _ := q.ListProjectTaskStats(ctx, wid)
	recent, _ := q.ListActivity(ctx, store.ListActivityParams{WorkspaceID: wid, Lim: 12})
	execs, _ := q.ListActiveExecutions(ctx, wid)
	byStatus := map[string]int64{}
	for _, st := range stats {
		byStatus[st.Status] = st.Total
	}
	feed := make([]events.Event, 0, len(recent))
	for _, e := range recent {
		feed = append(feed, events.FromRow(e))
	}
	return map[string]any{
		"workspace": c.WS, "activeProjects": nz(active), "activeProjectCount": totalActive, "attentionTasks": nz(attention), "openBlockers": nz(blockers),
		"workingEmployees": nz(working), "employeeCount": len(emps), "tasksByStatus": byStatus, "recentActivity": feed, "activeExecutions": nz(execs),
		"demoControls": s.Settings(ctx).DemoControls,
	}, nil
}

func nz[T any](v []T) []T {
	if v == nil {
		return []T{}
	}
	return v
}

func (s *Server) activity(c *Ctx) (any, error) {
	_, _ = c.Page()
	limit := int64(30)
	if l, _ := c.Page(); l > 0 && c.Query("limit") != "" {
		limit = l
	}
	var before int64
	if v := c.Query("before"); v != "" {
		before = parseInt(v)
	}
	rows, err := c.Q().ListActivity(c.R.Context(), store.ListActivityParams{WorkspaceID: c.WID(), ProjectID: c.Query("projectId"), EmployeeID: c.Query("employeeId"),
		TaskID: c.Query("taskId"), Before: before, Lim: limit})
	if err != nil {
		return nil, err
	}
	items := make([]events.Event, 0, len(rows))
	for _, e := range rows {
		items = append(items, events.FromRow(e))
	}
	var next any
	if int64(len(rows)) == limit && len(rows) > 0 {
		next = rows[len(rows)-1].Seq
	}
	return map[string]any{"items": items, "nextBefore": next}, nil
}

func parseInt(s string) int64 {
	var n int64
	for _, ch := range s {
		if ch < '0' || ch > '9' {
			return 0
		}
		n = n*10 + int64(ch-'0')
	}
	return n
}

type usageRow struct {
	Key          string `json:"key"`
	Name         string `json:"name"`
	Events       int64  `json:"events"`
	InputTokens  int64  `json:"inputTokens"`
	OutputTokens int64  `json:"outputTokens"`
	CostMicros   int64  `json:"costMicros"`
}

func (c *Ctx) usageRange() (string, string, error) {
	to := time.Now().UTC().AddDate(0, 0, 1).Format("2006-01-02")
	from := time.Now().UTC().AddDate(0, 0, -30).Format("2006-01-02")
	if v := c.Query("from"); v != "" {
		if _, err := time.Parse("2006-01-02", v); err != nil {
			return "", "", apperr.Field("from", "must be YYYY-MM-DD")
		}
		from = v
	}
	if v := c.Query("to"); v != "" {
		t, err := time.Parse("2006-01-02", v)
		if err != nil {
			return "", "", apperr.Field("to", "must be YYYY-MM-DD")
		}
		to = t.AddDate(0, 0, 1).Format("2006-01-02")
	}
	return from, to, nil
}

func (s *Server) usage(c *Ctx) (any, error) {
	from, to, err := c.usageRange()
	if err != nil {
		return nil, err
	}
	ctx, wid := c.R.Context(), c.WID()
	emps, _ := c.Q().ListEmployees(ctx, store.ListEmployeesParams{WorkspaceID: wid, IncludeArchived: 1})
	projs, _ := c.Q().ListProjects(ctx, store.ListProjectsParams{WorkspaceID: wid, IncludeArchived: 1, Lim: 500})
	empName, projName := map[string]string{}, map[string]string{}
	for _, e := range emps {
		empName[e.ID] = e.Name
	}
	for _, p := range projs {
		projName[p.ID] = p.Name
	}
	named := func(key string, names map[string]string) string {
		if n, ok := names[key]; ok {
			return n
		}
		if key == "" {
			return "Unattributed"
		}
		return key
	}
	arg := func() (string, string, string) { return wid, from, to }
	w, f, t := arg()
	var byEmp, byProv, byModel, byProj, byDay []usageRow
	r1, err := c.Q().UsageByEmployee(ctx, store.UsageByEmployeeParams{WorkspaceID: w, FromTs: f, ToTs: t})
	if err != nil {
		return nil, err
	}
	for _, r := range r1 {
		byEmp = append(byEmp, usageRow{r.Grp, named(r.Grp, empName), r.Events, r.InputTokens, r.OutputTokens, r.CostMicros})
	}
	r2, _ := c.Q().UsageByProvider(ctx, store.UsageByProviderParams{WorkspaceID: w, FromTs: f, ToTs: t})
	for _, r := range r2 {
		byProv = append(byProv, usageRow{r.Grp, r.Grp, r.Events, r.InputTokens, r.OutputTokens, r.CostMicros})
	}
	r3, _ := c.Q().UsageByModel(ctx, store.UsageByModelParams{WorkspaceID: w, FromTs: f, ToTs: t})
	for _, r := range r3 {
		byModel = append(byModel, usageRow{r.Grp, r.Grp, r.Events, r.InputTokens, r.OutputTokens, r.CostMicros})
	}
	r4, _ := c.Q().UsageByProject(ctx, store.UsageByProjectParams{WorkspaceID: w, FromTs: f, ToTs: t})
	for _, r := range r4 {
		byProj = append(byProj, usageRow{r.Grp, named(r.Grp, projName), r.Events, r.InputTokens, r.OutputTokens, r.CostMicros})
	}
	r5, _ := c.Q().UsageByDay(ctx, store.UsageByDayParams{WorkspaceID: w, FromTs: f, ToTs: t})
	for _, r := range r5 {
		byDay = append(byDay, usageRow{r.Grp, r.Grp, r.Events, r.InputTokens, r.OutputTokens, r.CostMicros})
	}
	var tot usageRow
	for _, r := range byProv {
		tot.Events += r.Events
		tot.InputTokens += r.InputTokens
		tot.OutputTokens += r.OutputTokens
		tot.CostMicros += r.CostMicros
	}
	return map[string]any{"from": f, "to": t, "totals": tot, "byEmployee": nzu(byEmp), "byProvider": nzu(byProv), "byModel": nzu(byModel),
		"byProject": nzu(byProj), "byDay": nzu(byDay),
		"note": "Tokens and costs are simulated by the mock executor; no provider was billed."}, nil
}

func nzu(v []usageRow) []usageRow {
	if v == nil {
		return []usageRow{}
	}
	return v
}

func (s *Server) usageEvents(c *Ctx) (any, error) {
	from, to, err := c.usageRange()
	if err != nil {
		return nil, err
	}
	limit, offset := c.Page()
	ctx := c.R.Context()
	total, err := c.Q().CountUsageEvents(ctx, store.CountUsageEventsParams{WorkspaceID: c.WID(), FromTs: from, ToTs: to, EmployeeID: c.Query("employeeId"), ProjectID: c.Query("projectId")})
	if err != nil {
		return nil, err
	}
	rows, err := c.Q().ListUsageEvents(ctx, store.ListUsageEventsParams{WorkspaceID: c.WID(), FromTs: from, ToTs: to, EmployeeID: c.Query("employeeId"),
		ProjectID: c.Query("projectId"), Lim: limit, Off: offset})
	return paged(rows, total, limit, offset), err
}

func (s *Server) search(c *Ctx) (any, error) {
	q := c.Query("q")
	if len(q) < 2 {
		return map[string]any{"messages": []any{}}, nil
	}
	rows, err := c.Q().SearchMessages(c.R.Context(), store.SearchMessagesParams{WorkspaceID: c.WID(), Q: &q, Lim: 25})
	return map[string]any{"messages": nz(rows)}, err
}

func scenarios() any { return scenarioList() }

var _ = ids.Now
