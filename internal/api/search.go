package api

import (
	"regexp"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/store"
)

var nonWord = regexp.MustCompile(`[^\p{L}\p{N}]+`)

// ftsQuery turns what a person typed into a safe FTS5 query: every word must match as a prefix.
func ftsQuery(q string) string {
	var parts []string
	for _, w := range nonWord.Split(q, -1) {
		if w != "" {
			parts = append(parts, `"`+w+`"*`)
		}
	}
	return strings.Join(parts, " ")
}

type searchHit struct {
	Kind           string `json:"kind"`
	ID             string `json:"id"`
	Title          string `json:"title"`
	Snippet        string `json:"snippet"`
	ProjectID      string `json:"projectId,omitempty"`
	ProjectName    string `json:"projectName,omitempty"`
	ConversationID string `json:"conversationId,omitempty"`
}

func (s *Server) mountSearch(r chi.Router) {
	r.Get("/search", s.get(func(c *Ctx) (any, error) {
		q := ftsQuery(c.Query("q"))
		if q == "" {
			return map[string]any{"items": []searchHit{}}, nil
		}
		rows, err := s.DB.Read.QueryContext(c.R.Context(), `
SELECT s.kind, s.ref_id, s.title, snippet(search_index, 1, '', '', '…', 14), s.project_id, COALESCE(p.name, '')
FROM search_index s LEFT JOIN projects p ON p.id = s.project_id AND s.project_id != ''
WHERE search_index MATCH ? AND s.workspace_id = ?
ORDER BY bm25(search_index, 8.0, 1.0) LIMIT 40`, q, c.WID())
		if err != nil {
			return nil, apperr.Invalid("That search could not be run. Try different words.")
		}
		defer rows.Close()
		items := []searchHit{}
		for rows.Next() {
			var h searchHit
			if err := rows.Scan(&h.Kind, &h.ID, &h.Title, &h.Snippet, &h.ProjectID, &h.ProjectName); err != nil {
				return nil, err
			}
			items = append(items, h)
		}
		// Message text lives outside the index (it changes constantly); a few conversation hits come from a direct scan.
		if raw := c.Query("q"); len(raw) >= 3 {
			if msgs, err := c.Q().SearchMessages(c.R.Context(), store.SearchMessagesParams{WorkspaceID: c.WID(), Q: &raw, Lim: 5}); err == nil {
				for _, m := range msgs {
					items = append(items, searchHit{Kind: "message", ID: m.ID, Title: m.ConversationTitle, Snippet: clip(m.Content, 140), ProjectID: m.ProjectID, ConversationID: m.ConversationID})
				}
			}
		}
		return map[string]any{"items": items}, rows.Err()
	}))
}

func clip(s string, n int) string {
	s = strings.Join(strings.Fields(s), " ")
	if len(s) > n {
		return s[:n-1] + "…"
	}
	return s
}

// mountActivity serves the employee status board and an employee's work overview.
func (s *Server) mountActivity(r chi.Router) {
	r.Get("/activity/employees", s.get(func(c *Ctx) (any, error) {
		ctx := c.R.Context()
		emps, err := c.Q().ListEmployees(ctx, store.ListEmployeesParams{WorkspaceID: c.WID()})
		if err != nil {
			return nil, err
		}
		active, err := c.Q().ListActiveWorkspaceExecutions(ctx, c.WID())
		if err != nil {
			return nil, err
		}
		byEmp := map[string][]store.ListActiveWorkspaceExecutionsRow{}
		for _, x := range active {
			byEmp[x.EmployeeID] = append(byEmp[x.EmployeeID], x)
		}
		type item struct {
			Employee   store.Employee                           `json:"employee"`
			Executions []store.ListActiveWorkspaceExecutionsRow `json:"executions"`
		}
		out := make([]item, 0, len(emps))
		for _, e := range emps {
			out = append(out, item{Employee: e, Executions: nz(byEmp[e.ID])})
		}
		return map[string]any{"items": out}, nil
	}))
	r.Get("/employees/{id}/overview", s.get(func(c *Ctx) (any, error) {
		ctx := c.R.Context()
		e, err := c.Q().GetEmployee(ctx, store.GetEmployeeParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Employee")
		}
		tasks, _ := c.Q().ListTasks(ctx, store.ListTasksParams{WorkspaceID: c.WID(), AssigneeID: e.ID, Lim: 50})
		convs, _ := c.Q().ListEmployeeConversations(ctx, e.ID)
		execs, _ := c.Q().ListEmployeeExecutionsDetailed(ctx, store.ListEmployeeExecutionsDetailedParams{EmployeeID: e.ID, Lim: 20})
		return map[string]any{"tasks": nz(tasks), "conversations": nz(convs), "executions": nz(execs)}, nil
	}))
}
