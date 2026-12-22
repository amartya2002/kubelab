package demo

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

const none = 1000 // "no date"

type taskSpec struct {
	title, desc, status, prio, who string
	due, start, est                int // days from today (none = unset); est in hours
	labels                         []string
	check                          []string // a leading "+" marks an item as done
	comments                       [][2]string
	subs                           [][2]string // {title, status}
	repeat                         string
	after                          string // title of a task in the same project this one waits for
}

type projectSpec struct {
	name, desc, status, color, kind string
	teams, emps                     []string
	tasks                           []taskSpec
}

type subprojectSpec struct {
	name, desc, status string
}

func subprojectsFor(parent projectSpec) []subprojectSpec {
	return []subprojectSpec{
		{"Discovery", "Scope, research and alignment for " + parent.name + ".", "planning"},
		{"Build", "Implementation and delivery for " + parent.name + ".", "active"},
		{"Launch", "Release, rollout and follow-up for " + parent.name + ".", "planning"},
	}
}

type employeeSpec struct{ name, role, bio, color string }

type teamSpec struct {
	name, desc, resp string
	members          []string
}

var labelColors = map[string]string{"Bug": "#ef4444", "Feature": "#6366f1", "Design": "#ec4899", "Client request": "#eab308", "Tech debt": "#78716c", "Content": "#14b8a6", "Research": "#d946ef", "Launch": "#f97316"}

var lumenEmployees = []employeeSpec{
	{"Maya", "Backend Engineer", "Owns services, APIs and data models. Prefers small, well-tested changes.", "#6366f1"},
	{"Priya", "Frontend Engineer", "Builds fast, accessible interfaces in React and keeps the design system honest.", "#8b5cf6"},
	{"Leo", "Reviewer", "Reviews code for correctness, concurrency and test coverage.", "#10b981"},
	{"Omar", "QA Engineer", "Writes test plans, hunts regressions and signs off releases.", "#0ea5e9"},
	{"Nina", "Product Designer", "Designs product surfaces, states and design tokens.", "#ec4899"},
	{"Sam", "Account Manager", "Client-facing: scopes work, keeps status honest and unblocks the team.", "#f59e0b"},
	{"Aria", "Growth Lead", "Runs growth experiments and lifecycle messaging.", "#f97316"},
	{"Zoe", "Content Strategist", "Writes case studies, docs and the Lumen blog.", "#14b8a6"},
}

var lumenTeams = []teamSpec{
	{"Engineering", "Builds and ships client and internal software.", "APIs, front ends, releases, code review, QA", []string{"Maya", "Priya", "Leo", "Omar"}},
	{"Design", "Interfaces and brand.", "UX, visual design, design systems", []string{"Nina"}},
	{"Client Services", "Owns the client relationship.", "Scoping, status, reporting, renewals", []string{"Sam"}},
	{"Growth & Content", "Marketing for Lumen and for clients.", "Experiments, lifecycle, blog, case studies", []string{"Aria", "Zoe"}},
}

func scaledEmployees() []employeeSpec {
	first := []string{"Ava", "Ben", "Chloe", "Dylan", "Elena", "Finn", "Grace", "Hugo", "Iris", "Jonah", "Kira", "Luca", "Mina", "Noah", "Opal", "Parker", "Quinn", "Ravi", "Sofia", "Theo", "Uma", "Vik", "Wren"}
	last := []string{"Adams", "Bennett", "Chen", "Davis"}
	roles := []string{"Software Engineer", "Product Manager", "Delivery Lead", "UX Researcher", "QA Engineer", "Data Analyst", "Account Director", "Copywriter", "DevOps Engineer", "Visual Designer"}
	colors := []string{"#2563eb", "#7c3aed", "#059669", "#db2777", "#0284c7", "#d97706"}
	out := make([]employeeSpec, 0, 92)
	for i := 0; i < 92; i++ {
		name := fmt.Sprintf("%s %s", first[i%len(first)], last[i/len(first)])
		out = append(out, employeeSpec{name, roles[i%len(roles)], "Works across Lumen's client delivery portfolio and internal operations.", colors[i%len(colors)]})
	}
	return out
}

func scaledTeams(employees []employeeSpec) []teamSpec {
	names := []string{"Platform", "Mobile", "Web", "Data & Insights", "Delivery", "Research", "Brand Studio", "Partnerships"}
	out := make([]teamSpec, 0, len(names))
	for i, name := range names {
		members := make([]string, 0, 12)
		for j := i; j < len(employees); j += len(names) {
			members = append(members, employees[j].name)
			if len(members) == 12 {
				break
			}
		}
		out = append(out, teamSpec{name, "A specialist practice supporting Lumen's agency teams.", "Planning, delivery and quality for " + name + ".", members})
	}
	return out
}

var lumenProjects = []projectSpec{
	{"Northwind Logistics Portal", "Client: Northwind Traders. Self-service portal for shippers: tracking, invoices and support.", "active", "#6366f1", "client", []string{"Engineering", "Design"}, []string{"Sam"}, []taskSpec{
		{"Design shipment tracking schema", "Tables for shipments, legs and scan events.", "done", "high", "Maya", -9, -16, 6, []string{"Feature"}, []string{"+Model shipments", "+Model scan events", "+Review with client"}, [][2]string{{"Maya", "Index on tracking number keeps lookups under 10ms."}}, nil, "", ""},
		{"Build tracking API", "REST endpoints for shipment lookup and live status.", "in_progress", "urgent", "Maya", 3, -4, 12, []string{"Feature"}, []string{"+GET /shipments/{id}", "List with filters", "Webhook on status change"}, [][2]string{{"Leo", "Please paginate the list endpoint before we expose it."}, {"Maya", "Done in the latest push."}}, [][2]string{{"Cursor pagination", "done"}, {"Rate limits", "todo"}}, "", "Design shipment tracking schema"},
		{"Tracking page UI", "Map, timeline and ETA for a single shipment.", "in_review", "high", "Priya", 1, -6, 10, []string{"Feature", "Design"}, []string{"+Timeline component", "+Empty and error states", "Mobile layout"}, [][2]string{{"Nina", "Spacing is off by 4px on the timeline connector."}}, nil, "", "Build tracking API"},
		{"Invoice download fails for large accounts", "PDF generation times out above 500 lines.", "todo", "urgent", "Maya", -1, none, 4, []string{"Bug", "Client request"}, nil, [][2]string{{"Sam", "Northwind flagged this twice this week."}}, nil, "", ""},
		{"Client sign-off on portal wireframes", "Waiting on Northwind's ops lead.", "blocked", "medium", "Sam", 5, none, 2, []string{"Client request"}, nil, nil, nil, "", ""},
		{"Weekly client status report", "Send progress, risks and next steps.", "todo", "medium", "Sam", 2, none, 1, []string{"Client request"}, []string{"Pull burndown", "Summarise risks"}, nil, nil, "weekly", ""},
		{"Load test the tracking API", "", "todo", "medium", "Omar", 12, 8, 6, []string{"Tech debt"}, nil, nil, nil, "", "Build tracking API"},
	}},
	{"Globex Brand Website", "Client: Globex Corp. New marketing site and brand refresh.", "active", "#0ea5e9", "client", []string{"Design", "Growth & Content"}, []string{"Priya", "Sam"}, []taskSpec{
		{"Brand discovery workshop", "", "done", "medium", "Nina", -20, -24, 8, []string{"Research"}, []string{"+Stakeholder interviews", "+Moodboard"}, nil, nil, "", ""},
		{"Homepage design", "Hero, proof points and product tiers.", "in_review", "high", "Nina", 2, -8, 14, []string{"Design"}, []string{"+Desktop", "Mobile", "Dark footer variant"}, [][2]string{{"Sam", "Globex wants the logo wall above the fold."}}, nil, "", "Brand discovery workshop"},
		{"Implement homepage", "", "in_progress", "high", "Priya", 9, 1, 16, []string{"Feature"}, nil, nil, [][2]string{{"Hero section", "in_progress"}, {"Pricing tiers", "todo"}}, "", "Homepage design"},
		{"Case study: Globex supply chain", "Draft with client quotes.", "todo", "medium", "Zoe", 14, 5, 6, []string{"Content"}, nil, nil, nil, "", ""},
		{"Fix contact form spam", "", "todo", "low", "Priya", 20, none, 2, []string{"Bug"}, nil, nil, nil, "", ""},
		{"SEO audit and redirects", "", "todo", "medium", "Aria", 16, 10, 5, []string{"Launch"}, []string{"Crawl existing site", "Redirect map"}, nil, nil, "", ""},
		{"Launch checklist", "", "todo", "high", "Omar", 25, none, 3, []string{"Launch"}, nil, nil, nil, "", ""},
	}},
	{"Initech Mobile Banking", "Client: Initech. iOS and Android retail banking app.", "active", "#a855f7", "client", []string{"Engineering"}, []string{"Nina", "Sam"}, []taskSpec{
		{"Biometric sign-in", "Face ID, fingerprint and PIN fallback.", "done", "high", "Priya", -12, -24, 12, []string{"Feature"}, nil, nil, nil, "", ""},
		{"Card controls screen", "Freeze, limits and travel notices.", "in_progress", "urgent", "Priya", 4, -3, 14, []string{"Feature"}, []string{"+Freeze toggle", "Spending limits", "Travel notice"}, [][2]string{{"Leo", "Limits must be enforced server-side, not only in the app."}}, nil, "", ""},
		{"Crash on statement export (Android 12)", "", "todo", "urgent", "Maya", 1, none, 3, []string{"Bug"}, nil, [][2]string{{"Omar", "Reproduced on Pixel 6, stack trace attached."}}, nil, "", ""},
		{"Accessibility audit", "VoiceOver and TalkBack pass.", "todo", "high", "Omar", 11, 6, 10, []string{"Research"}, nil, nil, nil, "", ""},
		{"Transaction search", "", "todo", "medium", "Maya", 18, 12, 10, []string{"Feature"}, nil, nil, nil, "", "Card controls screen"},
		{"Security review sign-off", "Waiting on Initech's security team.", "blocked", "high", "Sam", 7, none, 2, []string{"Client request"}, nil, nil, nil, "", ""},
	}},
	{"Umbrella Health Booking", "Client: Umbrella Health. Patient appointment booking and reminders.", "planning", "#22c55e", "client", []string{"Engineering", "Design"}, []string{"Sam"}, []taskSpec{
		{"Discovery and scope document", "", "in_progress", "high", "Sam", 3, -5, 8, []string{"Research"}, []string{"+Kick-off call", "Compliance questions", "Draft scope"}, nil, nil, "", ""},
		{"Booking flow prototype", "Clickable prototype for usability tests.", "todo", "high", "Nina", 10, 4, 12, []string{"Design"}, nil, nil, nil, "", "Discovery and scope document"},
		{"Reminder SMS and email templates", "", "todo", "medium", "Zoe", 16, 10, 4, []string{"Content"}, nil, nil, nil, "", ""},
		{"Choose scheduling provider", "Compare build vs. buy.", "todo", "medium", "Maya", 8, none, 4, []string{"Research", "Tech debt"}, nil, nil, nil, "", ""},
	}},
	{"Lumen Design System", "Side project: shared tokens and components used on every client build.", "active", "#ec4899", "side", []string{"Design", "Engineering"}, []string{"Priya"}, []taskSpec{
		{"Token audit", "", "done", "medium", "Nina", -14, -20, 6, []string{"Design"}, nil, nil, nil, "", ""},
		{"Button and input components", "", "in_progress", "high", "Priya", 5, -2, 8, []string{"Feature"}, []string{"+Button", "Input", "Select"}, nil, nil, "", ""},
		{"Dark mode tokens", "", "todo", "medium", "Nina", 15, 6, 5, []string{"Design"}, nil, nil, nil, "", ""},
		{"Publish docs site", "", "todo", "low", "Zoe", 30, none, 6, []string{"Content"}, nil, nil, nil, "", ""},
		{"Focus ring inconsistent in Safari", "", "todo", "low", "Priya", 9, none, 1, []string{"Bug"}, nil, nil, nil, "", ""},
	}},
	{"Lumen Labs", "Side project: internal tools and experiments, including the Relay workflows.", "active", "#f59e0b", "side", []string{"Engineering"}, []string{"Maya"}, []taskSpec{
		{"Time-tracking import", "Pull hours from the client billing sheets.", "in_progress", "medium", "Maya", 8, -3, 8, []string{"Feature"}, nil, nil, nil, "", ""},
		{"Auto-draft weekly client reports", "Agents draft the report, Sam edits.", "todo", "high", "Maya", 13, 5, 8, []string{"Feature", "Research"}, nil, nil, nil, "", ""},
		{"Estimate accuracy dashboard", "", "todo", "low", "Aria", 28, none, 10, []string{"Research"}, nil, nil, nil, "", ""},
		{"Retire the old invoicing script", "", "todo", "low", "Leo", 35, none, 3, []string{"Tech debt"}, nil, nil, nil, "", ""},
	}},
	{"Lumen Website & Blog", "Side project: lumen.example, the agency's own site, case studies and writing.", "active", "#14b8a6", "side", []string{"Growth & Content"}, []string{"Priya"}, []taskSpec{
		{"Redesign case study template", "", "in_review", "medium", "Nina", 3, -7, 6, []string{"Design"}, nil, nil, nil, "", ""},
		{"Write: how we scope fixed-price projects", "", "in_progress", "medium", "Zoe", 6, -2, 5, []string{"Content"}, []string{"+Outline", "First draft", "Edit"}, nil, nil, "", ""},
		{"Newsletter: Q4 roundup", "", "todo", "low", "Aria", 21, 14, 3, []string{"Content"}, nil, nil, nil, "monthly", ""},
		{"Fix broken links in older posts", "", "todo", "low", "Zoe", 12, none, 2, []string{"Bug"}, nil, nil, nil, "", ""},
		{"Add site search", "", "todo", "low", "Priya", 40, none, 8, []string{"Feature"}, nil, nil, nil, "", ""},
	}},
}

func (s *Seeder) populate(ctx context.Context, ws store.Workspace, userID string) error {
	dir := filepath.Join(s.DataDir, "demo-projects")
	projects := append([]projectSpec(nil), lumenProjects...)
	scaled := scaledEmployees()
	for i := 0; i < 18; i++ {
		projectName := fmt.Sprintf("%02d %s", i+1, []string{"Meridian Commerce", "Atlas Climate", "Cedar Health", "Orbit Education", "Harbor Finance", "Juniper Travel"}[i%6])
		teamName := []string{"Platform", "Mobile", "Web", "Data & Insights", "Delivery", "Research", "Brand Studio", "Partnerships"}[i%8]
		who := scaled[(i*5)%len(scaled)].name
		tasks := make([]taskSpec, 0, 8)
		for j, title := range []string{"Discovery and stakeholder interviews", "Information architecture", "High-fidelity prototype", "Build primary workflow", "Integrate analytics", "Cross-browser QA", "Client review and revisions", "Launch readiness"} {
			status := "todo"
			if j == 0 {
				status = "done"
			} else if j == 3 {
				status = "in_progress"
			}
			tasks = append(tasks, taskSpec{title, "Agency delivery workstream for " + projectName + ".", status, []string{"low", "medium", "high"}[j%3], scaled[(i*5+j)%len(scaled)].name, j + 1, j - 4, 2 + j, []string{"Feature"}, nil, nil, nil, "", ""})
		}
		projects = append(projects, projectSpec{projectName, "Client engagement managed by Lumen Corp's multidisciplinary agency team.", []string{"active", "planning", "paused"}[i%3], []string{"#2563eb", "#7c3aed", "#059669", "#db2777"}[i%4], "client", []string{teamName}, []string{who}, tasks})
	}
	teams := append([]teamSpec(nil), lumenTeams...)
	teams = append(teams, scaledTeams(scaled)...)
	employees := append([]employeeSpec(nil), lumenEmployees...)
	employees = append(employees, scaled...)
	for _, p := range projects {
		slug := strings.ReplaceAll(strings.ToLower(p.name), " ", "-")
		if err := os.MkdirAll(filepath.Join(dir, slug), 0o755); err != nil {
			return err
		}
		_ = os.WriteFile(filepath.Join(dir, slug, "README.md"), []byte("# "+p.name+"\n\n"+p.desc+"\n\nDemo directory created by `relay demo seed`.\n"), 0o644)
		for _, sub := range subprojectsFor(p) {
			if err := os.MkdirAll(filepath.Join(dir, slug, strings.ReplaceAll(strings.ToLower(sub.name), " ", "-")), 0o755); err != nil {
				return err
			}
		}
	}
	return s.Bus.Tx(ctx, func(tx *events.Tx) error {
		q := tx.Q
		act := func(typ, projectID, summary string, payload any) error {
			_, err := tx.Emit(events.New{WorkspaceID: ws.ID, Type: typ, ProjectID: projectID, ActorType: "user", ActorID: userID, Activity: true, Summary: summary, Payload: payload})
			return err
		}
		E := map[string]store.Employee{}
		for _, e := range employees {
			row, err := q.CreateEmployee(ctx, store.CreateEmployeeParams{ID: ids.New(ids.Employee), WorkspaceID: ws.ID, Name: e.name, Role: e.role, Bio: e.bio, AvatarColor: e.color, CanEditFiles: true})
			if err != nil {
				return err
			}
			E[e.name] = row
			if err := act("employee.created", "", "Employee hired: "+e.name+" ("+e.role+")", row); err != nil {
				return err
			}
		}
		T := map[string]store.Team{}
		for _, t := range teams {
			row, err := q.CreateTeam(ctx, store.CreateTeamParams{ID: ids.New(ids.Team), WorkspaceID: ws.ID, Name: t.name, Description: t.desc, Responsibilities: t.resp})
			if err != nil {
				return err
			}
			T[t.name] = row
			for _, m := range t.members {
				if err := q.AddTeamMember(ctx, store.AddTeamMemberParams{TeamID: row.ID, EmployeeID: E[m].ID}); err != nil {
					return err
				}
			}
			if err := act("team.created", "", "Team created: "+t.name, row); err != nil {
				return err
			}
		}
		day := func(n int) string {
			if n == none {
				return ""
			}
			return time.Now().UTC().AddDate(0, 0, n).Format("2006-01-02")
		}
		P := map[string]store.Project{}
		var clientIDs, sideIDs, allIDs []string
		for _, p := range projects {
			slug := strings.ReplaceAll(strings.ToLower(p.name), " ", "-")
			row, err := q.CreateProject(ctx, store.CreateProjectParams{ID: ids.New(ids.Project), WorkspaceID: ws.ID, Name: p.name, Description: p.desc, Status: p.status,
				Directory: filepath.Join(dir, slug), Color: p.color, Kind: "software", CreatedBy: userID})
			if err != nil {
				return err
			}
			P[p.name] = row
			allIDs = append(allIDs, row.ID)
			if p.kind == "client" {
				clientIDs = append(clientIDs, row.ID)
			} else {
				sideIDs = append(sideIDs, row.ID)
			}
			for _, t := range p.teams {
				if err := q.AddProjectTeam(ctx, store.AddProjectTeamParams{ProjectID: row.ID, TeamID: T[t].ID}); err != nil {
					return err
				}
			}
			for _, e := range p.emps {
				if err := q.AddProjectEmployee(ctx, store.AddProjectEmployeeParams{ProjectID: row.ID, EmployeeID: E[e].ID}); err != nil {
					return err
				}
			}
			if err := act("project.created", row.ID, "Project created: "+p.name, row); err != nil {
				return err
			}
			for _, sub := range subprojectsFor(p) {
				childName := p.name + " / " + sub.name
				childSlug := strings.ReplaceAll(strings.ToLower(sub.name), " ", "-")
				child, err := q.CreateProject(ctx, store.CreateProjectParams{ID: ids.New(ids.Project), WorkspaceID: ws.ID, Name: childName, Description: sub.desc, Status: sub.status,
					Directory: filepath.Join(dir, slug, childSlug), Color: p.color, Kind: "software", CreatedBy: userID, ParentID: ptr(row.ID)})
				if err != nil {
					return err
				}
				P[childName] = child
				allIDs = append(allIDs, child.ID)
				for _, t := range p.teams {
					if err := q.AddProjectTeam(ctx, store.AddProjectTeamParams{ProjectID: child.ID, TeamID: T[t].ID}); err != nil {
						return err
					}
				}
				for _, e := range p.emps {
					if err := q.AddProjectEmployee(ctx, store.AddProjectEmployeeParams{ProjectID: child.ID, EmployeeID: E[e].ID}); err != nil {
						return err
					}
				}
				if err := act("project.created", child.ID, "Subproject created: "+childName, child); err != nil {
					return err
				}
			}
			// Labels (per project, matched by name on boards), then tasks.
			L := map[string]string{}
			for _, name := range []string{"Bug", "Feature", "Design", "Client request", "Tech debt", "Content", "Research", "Launch"} {
				l, err := q.CreateLabel(ctx, store.CreateLabelParams{ID: ids.New("lbl"), WorkspaceID: ws.ID, ProjectID: row.ID, Name: name, Color: labelColors[name]})
				if err != nil {
					return err
				}
				L[name] = l.ID
			}
			byTitle := map[string]store.Task{}
			for i, t := range p.tasks {
				var aid *string
				if e, ok := E[t.who]; ok {
					aid = ptr(e.ID)
				}
				mk := func(title, desc, status, prio string) (store.Task, error) {
					task, err := q.CreateTask(ctx, store.CreateTaskParams{ID: ids.New(ids.Task), WorkspaceID: ws.ID, ProjectID: row.ID, Title: title, Description: desc, Status: status, Priority: prio, AssigneeID: aid, Source: "user", DueDate: day(t.due), CreatedBy: "user:" + userID})
					if err != nil {
						return task, err
					}
					if status == "done" {
						if task, err = q.UpdateTask(ctx, store.UpdateTaskParams{Title: task.Title, Description: task.Description, Status: "done", Priority: task.Priority, AssigneeID: task.AssigneeID, DueDate: task.DueDate, CompletedAt: ptr(ids.Now()), WorkspaceID: ws.ID, ID: task.ID}); err != nil {
							return task, err
						}
					}
					return task, act("task.created", row.ID, "Task created: "+title, task)
				}
				task, err := mk(t.title, t.desc, t.status, t.prio)
				if err != nil {
					return err
				}
				start := ""
				if t.start != none {
					start = day(t.start)
				}
				if task, err = q.UpdateTaskExtras(ctx, store.UpdateTaskExtrasParams{StartDate: start, EstimateMinutes: int64(t.est * 60), Recurrence: t.repeat, Position: float64(i + 1), WorkspaceID: ws.ID, ID: task.ID}); err != nil {
					return err
				}
				byTitle[t.title] = task
				for _, l := range t.labels {
					if err := q.AddTaskLabel(ctx, store.AddTaskLabelParams{TaskID: task.ID, LabelID: L[l]}); err != nil {
						return err
					}
				}
				for _, c := range t.check {
					done := strings.HasPrefix(c, "+")
					it, err := q.CreateChecklistItem(ctx, store.CreateChecklistItemParams{ID: ids.New("chk"), TaskID: task.ID, Text: strings.TrimPrefix(c, "+"), TaskID_2: task.ID})
					if err != nil {
						return err
					}
					if done {
						if _, err := q.UpdateChecklistItem(ctx, store.UpdateChecklistItemParams{Text: it.Text, Done: 1, ID: it.ID}); err != nil {
							return err
						}
					}
				}
				for _, c := range t.comments {
					author := E[c[0]]
					if _, err := q.CreateTaskComment(ctx, store.CreateTaskCommentParams{ID: ids.New("cmt"), WorkspaceID: ws.ID, TaskID: task.ID, AuthorID: "employee:" + author.ID, AuthorName: author.Name, Body: c[1]}); err != nil {
						return err
					}
				}
				for _, sub := range t.subs {
					st, err := mk(sub[0], "", sub[1], "medium")
					if err != nil {
						return err
					}
					if _, err := q.UpdateTaskExtras(ctx, store.UpdateTaskExtrasParams{StartDate: "", ParentID: ptr(task.ID), Position: 1, WorkspaceID: ws.ID, ID: st.ID}); err != nil {
						return err
					}
				}
			}
			for _, t := range p.tasks {
				if dep, ok := byTitle[t.after]; ok && t.after != "" {
					if err := q.AddTaskDependency(ctx, store.AddTaskDependencyParams{TaskID: byTitle[t.title].ID, DependsOnTaskID: dep.ID}); err != nil {
						return err
					}
				}
			}
		}

		// Boards: saved scopes over projects and labels, each with a few saved views.
		cfg := func(c map[string]any) string { b, _ := json.Marshal(c); return string(b) }
		flt := func(f map[string]any) map[string]any {
			base := map[string]any{"q": "", "status": []string{}, "priority": []string{}, "assignee": []string{}, "label": []string{}, "due": ""}
			for k, v := range f {
				base[k] = v
			}
			return base
		}
		list := func(v []string) string { b, _ := json.Marshal(v); return string(b) }
		for _, b := range []struct {
			name, key, desc, color string
			projects, labels       []string
			views                  []struct{ name, typ, cfg string }
		}{
			{"Client delivery", "CLNT", "Everything in flight for clients, in one place.", "#6366f1", clientIDs, nil, []struct{ name, typ, cfg string }{
				{"Needs review", "board", cfg(map[string]any{"group": "status", "sort": "priority", "showSubtasks": false, "filters": flt(map[string]any{"status": []string{"in_review", "blocked"}})})},
				{"By assignee", "list", cfg(map[string]any{"group": "assignee", "sort": "due", "showSubtasks": true, "filters": flt(nil)})},
				{"Timeline", "timeline", cfg(map[string]any{"group": "status", "sort": "manual", "showSubtasks": false, "filters": flt(nil)})},
			}},
			{"Side projects", "SIDE", "Design system, Labs and the Lumen site.", "#ec4899", sideIDs, nil, []struct{ name, typ, cfg string }{
				{"This month", "calendar", cfg(map[string]any{"group": "status", "sort": "manual", "showSubtasks": false, "filters": flt(nil)})},
			}},
			{"Bugs and client requests", "FIX", "Bugs and client requests across every project.", "#ef4444", allIDs, []string{"bug", "client request"}, []struct{ name, typ, cfg string }{
				{"Urgent first", "table", cfg(map[string]any{"group": "status", "sort": "priority", "showSubtasks": false, "filters": flt(nil)})},
			}},
			{"Northwind portal", "NWL", "Just the Northwind engagement.", "#0ea5e9", []string{P["Northwind Logistics Portal"].ID}, nil, nil},
		} {
			row, err := q.CreateBoard(ctx, store.CreateBoardParams{ID: ids.New("brd"), WorkspaceID: ws.ID, Name: b.name, Key: b.key, Description: b.desc, Color: b.color, ProjectIds: list(b.projects), LabelNames: list(b.labels), CreatedBy: userID})
			if err != nil {
				return err
			}
			for _, v := range b.views {
				if _, err := q.CreateBoardView(ctx, store.CreateBoardViewParams{ID: ids.New("viw"), WorkspaceID: ws.ID, BoardID: row.ID, Name: v.name, Type: v.typ, Config: v.cfg, Shared: 1, OwnerID: userID, BoardID_2: row.ID}); err != nil {
					return err
				}
			}
		}
		for i := 0; i < 8; i++ {
			boardProjects := make([]string, 0, 6)
			for j := 0; j < 6; j++ {
				boardProjects = append(boardProjects, allIDs[(i*3+j)%len(allIDs)])
			}
			row, err := q.CreateBoard(ctx, store.CreateBoardParams{ID: ids.New("brd"), WorkspaceID: ws.ID, Name: fmt.Sprintf("Delivery pod %d", i+1), Key: fmt.Sprintf("POD%d", i+1), Description: "Cross-project delivery view for an agency pod.", Color: []string{"#2563eb", "#7c3aed", "#059669", "#db2777"}[i%4], ProjectIds: list(boardProjects), LabelNames: list([]string{"Bug", "Feature", "Client request"}), CreatedBy: userID})
			if err != nil {
				return err
			}
			for _, v := range []struct{ name, typ string }{{"Active work", "board"}, {"Due dates", "timeline"}} {
				if _, err := q.CreateBoardView(ctx, store.CreateBoardViewParams{ID: ids.New("viw"), WorkspaceID: ws.ID, BoardID: row.ID, Name: v.name, Type: v.typ, Config: cfg(map[string]any{"group": "status", "sort": "due", "showSubtasks": true, "filters": flt(nil)}), Shared: 1, OwnerID: userID, BoardID_2: row.ID}); err != nil {
					return err
				}
			}
		}

		// Conversations with history.
		conv := func(project, title string, emps ...string) (store.Conversation, error) {
			c, err := q.CreateConversation(ctx, store.CreateConversationParams{ID: ids.New(ids.Conversation), WorkspaceID: ws.ID, ProjectID: P[project].ID, Kind: "project", Title: title, CreatedBy: userID})
			if err != nil {
				return c, err
			}
			for _, e := range emps {
				if err := q.AddConversationParticipant(ctx, store.AddConversationParticipantParams{ConversationID: c.ID, EmployeeID: E[e].ID}); err != nil {
					return c, err
				}
			}
			return c, act("conversation.created", P[project].ID, "Conversation started: "+title, c)
		}
		type line struct{ who, kind, text string }
		talk := func(c store.Conversation, lines []line) error {
			for _, l := range lines {
				at, aid, meta := "employee", E[l.who].ID, any(map[string]any{})
				if l.who == "" {
					at, aid = "user", userID
				}
				if l.kind == "activity" {
					meta = map[string]any{"key": ids.New("act"), "tool": "file.write", "title": l.text, "detail": "done", "status": "done"}
				}
				if _, err := q.CreateMessage(ctx, store.CreateMessageParams{ID: ids.New(ids.Message), WorkspaceID: ws.ID, ConversationID: c.ID, AuthorType: at, AuthorID: aid, Kind: l.kind, Content: l.text, Status: "complete", Metadata: jsonx.Of(meta)}); err != nil {
					return err
				}
			}
			return q.TouchConversation(ctx, c.ID)
		}
		c1, err := conv("Northwind Logistics Portal", "Tracking API", "Maya", "Leo")
		if err != nil {
			return err
		}
		if err := talk(c1, []line{
			{"", "text", "@Maya the tracking API is next for Northwind. Lookup by tracking number, plus a webhook when status changes."},
			{"Maya", "text", "On it. Plan:\n\n1. Shipment and scan-event tables\n2. `GET /shipments/{id}` with cursor pagination\n3. Webhook delivery with retries"},
			{"Maya", "activity", "Writing internal/shipments/service.go"},
			{"Leo", "text", "Reviewed the first pass. Pagination is good. Add a test for an unknown tracking number."},
		}); err != nil {
			return err
		}
		c2, err := conv("Globex Brand Website", "Homepage direction", "Nina", "Priya", "Sam")
		if err != nil {
			return err
		}
		if err := talk(c2, []line{
			{"", "text", "@Nina Globex wants the logo wall above the fold. Can you rework the hero?"},
			{"Nina", "text", "Yes. I'll try a compact hero with the logo wall directly below, and share two variants for the review."},
			{"Sam", "text", "I'll book the review with Globex for Thursday."},
		}); err != nil {
			return err
		}
		c3, err := conv("Initech Mobile Banking", "Android export crash", "Maya", "Omar")
		if err != nil {
			return err
		}
		if err := talk(c3, []line{
			{"Omar", "text", "Statement export crashes on Android 12. Reproduced on a Pixel 6, trace is on the task."},
			{"Maya", "text", "Likely the storage permission change in API 31. I'll switch to the share sheet instead of writing to disk."},
		}); err != nil {
			return err
		}
		c4, err := conv("Lumen Labs", "Weekly report drafts", "Maya", "Sam", "Zoe")
		if err != nil {
			return err
		}
		if err := talk(c4, []line{
			{"", "text", "Idea: let the agents draft the weekly client report from the board, then Sam edits."},
			{"Zoe", "text", "I can write the tone guide so the drafts sound like us."},
		}); err != nil {
			return err
		}
		for i, p := range projects[7:] {
			for j, title := range []string{"Kickoff and scope", "Design review", "Weekly delivery sync"} {
				first := scaled[(i*5+j)%len(scaled)].name
				second := scaled[(i*5+j+1)%len(scaled)].name
				c, err := conv(p.name, title, first, second)
				if err != nil {
					return err
				}
				if err := talk(c, []line{
					{"", "text", "Please share the latest status, risks, decisions and next actions for " + p.name + "."},
					{first, "text", "Status is moving forward. I will post the current work and any open questions before the next review."},
					{second, "text", "I will take the next action and keep the client-facing update aligned with the board."},
				}); err != nil {
					return err
				}
			}
		}

		// Shared context.
		for _, r := range []struct{ project, kind, title, body, by, sev string }{
			{"Northwind Logistics Portal", "decision", "Cursor pagination for all list endpoints", "Offset pagination breaks while shipments are updating. Every list endpoint uses opaque cursors.", "Maya", ""},
			{"Initech Mobile Banking", "finding", "Limits enforced only in the app", "Card limits are checked on the device. The server must enforce them too.", "Leo", "high"},
			{"Globex Brand Website", "decision", "Ship on the client's existing CMS", "Globex keeps editing in their CMS. We deliver a front end only.", "Sam", ""},
		} {
			rec, err := q.CreateContextRecord(ctx, store.CreateContextRecordParams{ID: ids.New(ids.Context), WorkspaceID: ws.ID, ProjectID: P[r.project].ID, Kind: r.kind, Title: r.title, Body: r.body, Severity: r.sev, AuthorType: "employee", AuthorID: E[r.by].ID})
			if err != nil {
				return err
			}
			if _, err := q.CreateContextRevision(ctx, store.CreateContextRevisionParams{ID: ids.New(ids.Revision), RecordID: rec.ID, Revision: 1, Title: rec.Title, Body: rec.Body, Status: "active", AuthorType: "employee", AuthorID: E[r.by].ID}); err != nil {
				return err
			}
		}

		// Simulated usage history across the last 14 days (deterministic).
		rng := rand.New(rand.NewSource(42))
		names := make([]string, 0, len(E))
		for _, e := range employees {
			names = append(names, e.name)
		}
		for d := 13; d >= 0; d-- {
			for i := 0; i < 4+rng.Intn(6); i++ {
				e := E[names[rng.Intn(len(names))]]
				in, out := 1500+rng.Intn(6000), 400+rng.Intn(2500)
				ts := time.Now().UTC().AddDate(0, 0, -d).Add(-time.Duration(rng.Intn(600)) * time.Minute)
				if _, err := q.CreateUsageEvent(ctx, store.CreateUsageEventParams{ID: ids.New(ids.Usage), WorkspaceID: ws.ID, EmployeeID: e.ID, ProjectID: allIDs[rng.Intn(len(allIDs))], Provider: "mock", Model: "mock-1",
					InputTokens: int64(in), OutputTokens: int64(out), CostMicros: executor.CostMicros("mock", "mock-1", in, 0, out), Simulated: true, CreatedAt: ids.Format(ts)}); err != nil {
					return err
				}
			}
		}
		return nil
	})
}
