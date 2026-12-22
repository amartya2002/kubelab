package agent

import (
	"context"
	"fmt"
	"net/url"
	"strings"
)

func argStr(a map[string]any, k string) string {
	switch v := a[k].(type) {
	case string:
		return strings.TrimSpace(v)
	case float64:
		return fmt.Sprint(v)
	}
	return ""
}

func argHas(a map[string]any, k string) bool { _, ok := a[k]; return ok }

func argList(a map[string]any, k string) []string {
	var out []string
	switch v := a[k].(type) {
	case []any:
		for _, x := range v {
			if s, ok := x.(string); ok && strings.TrimSpace(s) != "" {
				out = append(out, strings.TrimSpace(s))
			}
		}
	case string:
		for _, s := range strings.Split(v, ",") {
			if s = strings.TrimSpace(s); s != "" {
				out = append(out, s)
			}
		}
	}
	return out
}

type namedRef struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Title string `json:"title"`
	Role  string `json:"role"`
}

func (n namedRef) label() string { return firstNonEmpty(n.Name, n.Title) }

// resolve finds the single item whose ID or name matches (case-insensitive), or explains what exists.
func resolve(kind, want string, items []namedRef) (namedRef, error) {
	want = strings.TrimSpace(want)
	if want == "" {
		return namedRef{}, fmt.Errorf("no %s was given", kind)
	}
	var names []string
	for _, it := range items {
		if it.ID == want || strings.EqualFold(it.label(), want) {
			return it, nil
		}
		names = append(names, it.label())
	}
	list := "none exist yet"
	if len(names) > 0 {
		if len(names) > 12 {
			names = append(names[:12], "…")
		}
		list = "available: " + strings.Join(names, ", ")
	}
	return namedRef{}, fmt.Errorf("there is no %s called “%s” (%s)", kind, want, list)
}

func (st *runState) list(ctx context.Context, path string) ([]namedRef, error) {
	var out struct {
		Items []namedRef `json:"items"`
	}
	if err := st.api(ctx, "GET", path, nil, &out); err != nil {
		return nil, err
	}
	return out.Items, nil
}

func (st *runState) employee(ctx context.Context, name string) (namedRef, error) {
	items, err := st.list(ctx, "/employees")
	if err != nil {
		return namedRef{}, err
	}
	return resolve("employee", name, items)
}

// project resolves a project by name, defaulting to the one this conversation belongs to.
func (st *runState) project(ctx context.Context, name string) (namedRef, error) {
	if name == "" {
		if st.run.ProjectID == "" {
			return namedRef{}, fmt.Errorf("this conversation has no project, so name one")
		}
		return namedRef{ID: st.run.ProjectID}, nil
	}
	items, err := st.list(ctx, "/projects?limit=200")
	if err != nil {
		return namedRef{}, err
	}
	return resolve("project", name, items)
}

func (st *runState) employeeIDs(ctx context.Context, names []string) ([]string, error) {
	items, err := st.list(ctx, "/employees")
	if err != nil {
		return nil, err
	}
	var out []string
	for _, n := range names {
		e, err := resolve("employee", n, items)
		if err != nil {
			return nil, err
		}
		out = append(out, e.ID)
	}
	return out, nil
}

// perform carries out one allowed action through Relay's API.
func (st *runState) perform(ctx context.Context, c Call) (string, error) {
	a := c.Args
	switch c.Name {
	case "create_employee":
		if st.created >= st.pol.MaxEmployeesPerRun {
			return "", blocked("Over the limit of %d new employees per reply.", st.pol.MaxEmployeesPerRun)
		}
		name, role := argStr(a, "name"), argStr(a, "role")
		if name == "" || role == "" {
			return "", fmt.Errorf("name and role are required")
		}
		body := map[string]any{"name": name, "role": role, "bio": argStr(a, "bio"), "responsibilities": argStr(a, "responsibilities"),
			"instructions": argStr(a, "instructions"), "canEditFiles": st.pol.NewEmployeesCanEditFiles}
		if err := st.api(ctx, "POST", "/employees", body, nil); err != nil {
			return "", err
		}
		st.created++
		return fmt.Sprintf("created the employee “%s” (%s)", name, role), nil

	case "update_employee":
		e, err := st.employee(ctx, argStr(a, "employee"))
		if err != nil {
			return "", err
		}
		body := map[string]any{}
		for _, k := range []string{"name", "role", "bio", "responsibilities", "instructions"} {
			if argHas(a, k) {
				body[k] = argStr(a, k)
			}
		}
		if len(body) == 0 {
			return "", fmt.Errorf("nothing to change")
		}
		if err := st.api(ctx, "PATCH", "/employees/"+e.ID, body, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("updated the employee “%s”", e.Name), nil

	case "archive_employee":
		e, err := st.employee(ctx, argStr(a, "employee"))
		if err != nil {
			return "", err
		}
		if e.ID == st.run.EmployeeID {
			return "", blocked("Employees cannot archive themselves.")
		}
		if err := st.api(ctx, "POST", "/employees/"+e.ID+"/archive", map[string]any{}, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("archived the employee “%s”", e.Name), nil

	case "delete_employee":
		e, err := st.employee(ctx, argStr(a, "employee"))
		if err != nil {
			return "", err
		}
		if e.ID == st.run.EmployeeID {
			return "", blocked("Employees cannot delete themselves.")
		}
		if err := st.api(ctx, "DELETE", "/employees/"+e.ID, nil, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("deleted the employee “%s”", e.Name), nil

	case "delete_context":
		want := argStr(a, "title")
		id := want
		if !strings.HasPrefix(want, "ctx_") {
			p, err := st.project(ctx, argStr(a, "project"))
			if err != nil {
				return "", err
			}
			items, err := st.list(ctx, "/projects/"+p.ID+"/context?limit=200")
			if err != nil {
				return "", err
			}
			r, err := resolve("context record", want, items)
			if err != nil {
				return "", err
			}
			id = r.ID
		}
		if err := st.api(ctx, "DELETE", "/context/"+id, nil, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("deleted the context record “%s”", want), nil

	case "send_message":
		return st.sendMessage(ctx, a)

	case "create_project":
		name := argStr(a, "name")
		if name == "" {
			return "", fmt.Errorf("name is required")
		}
		body := map[string]any{"name": name, "description": argStr(a, "description")}
		if k := argStr(a, "kind"); k != "" {
			body["kind"] = k
		}
		if err := st.api(ctx, "POST", "/projects", body, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("created the project “%s”", name), nil

	case "create_team", "create_subteam":
		name := argStr(a, "name")
		if name == "" {
			return "", fmt.Errorf("name is required")
		}
		var members []string
		if ms := argList(a, "members"); len(ms) > 0 {
			var err error
			if members, err = st.employeeIDs(ctx, ms); err != nil {
				return "", err
			}
		}
		body := map[string]any{"name": name, "description": argStr(a, "description")}
		if parentName := argStr(a, "parentTeam"); parentName != "" {
			teams, err := st.list(ctx, "/teams")
			if err != nil {
				return "", err
			}
			parent, err := resolve("parent team", parentName, teams)
			if err != nil {
				return "", err
			}
			body["parentId"] = parent.ID
		}
		var team struct {
			ID string `json:"id"`
		}
		if err := st.api(ctx, "POST", "/teams", body, &team); err != nil {
			return "", err
		}
		if len(members) > 0 {
			if err := st.api(ctx, "PUT", "/teams/"+team.ID+"/members", map[string]any{"employeeIds": members}, nil); err != nil {
				return "", fmt.Errorf("the team was created but its members were not added: %w", err)
			}
		}
		return fmt.Sprintf("created the team “%s” with %d member(s)", name, len(members)), nil

	case "add_team_members":
		teams, err := st.list(ctx, "/teams")
		if err != nil {
			return "", err
		}
		t, err := resolve("team", argStr(a, "team"), teams)
		if err != nil {
			return "", err
		}
		add, err := st.employeeIDs(ctx, argList(a, "members"))
		if err != nil || len(add) == 0 {
			return "", firstErr(err, fmt.Errorf("members are required"))
		}
		var detail struct {
			Members []namedRef `json:"members"`
		}
		if err := st.api(ctx, "GET", "/teams/"+t.ID, nil, &detail); err != nil {
			return "", err
		}
		seen := map[string]bool{}
		var all []string
		for _, m := range detail.Members {
			seen[m.ID] = true
			all = append(all, m.ID)
		}
		for _, id := range add {
			if !seen[id] {
				seen[id] = true
				all = append(all, id)
			}
		}
		if err := st.api(ctx, "PUT", "/teams/"+t.ID+"/members", map[string]any{"employeeIds": all}, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("added %d member(s) to the team “%s”", len(add), t.Name), nil

	case "update_team":
		teams, err := st.list(ctx, "/teams")
		if err != nil {
			return "", err
		}
		t, err := resolve("team", argStr(a, "team"), teams)
		if err != nil {
			return "", err
		}
		body := map[string]any{}
		for _, k := range []string{"name", "description"} {
			if argHas(a, k) {
				body[k] = argStr(a, k)
			}
		}
		if len(body) == 0 {
			return "", fmt.Errorf("nothing to change")
		}
		if err := st.api(ctx, "PATCH", "/teams/"+t.ID, body, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("updated the team “%s”", t.Name), nil

	case "delete_team":
		teams, err := st.list(ctx, "/teams")
		if err != nil {
			return "", err
		}
		t, err := resolve("team", argStr(a, "team"), teams)
		if err != nil {
			return "", err
		}
		if err := st.api(ctx, "DELETE", "/teams/"+t.ID, nil, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("deleted the team “%s”", t.Name), nil

	case "update_project":
		p, err := st.project(ctx, argStr(a, "project"))
		if err != nil {
			return "", err
		}
		body := map[string]any{}
		for _, k := range []string{"name", "description", "status"} {
			if argHas(a, k) {
				body[k] = argStr(a, k)
			}
		}
		if len(body) == 0 {
			return "", fmt.Errorf("nothing to change")
		}
		if err := st.api(ctx, "PATCH", "/projects/"+p.ID, body, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("updated the project “%s”", firstNonEmpty(p.Name, argStr(a, "project"))), nil

	case "delete_project":
		if argStr(a, "project") == "" {
			return "", fmt.Errorf("name the project to delete")
		}
		p, err := st.project(ctx, argStr(a, "project"))
		if err != nil {
			return "", err
		}
		if err := st.api(ctx, "DELETE", "/projects/"+p.ID, nil, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("deleted the project “%s”", firstNonEmpty(p.Name, argStr(a, "project"))), nil

	case "create_conversation":
		title := argStr(a, "title")
		if title == "" {
			return "", fmt.Errorf("title is required")
		}
		members, err := st.memberIDs(ctx, argList(a, "members"))
		if err != nil {
			return "", err
		}
		body := map[string]any{"title": title, "participantIds": members}
		projectName := argStr(a, "project")
		if projectName != "" || st.run.ProjectID != "" {
			pr, err := st.project(ctx, projectName)
			if err != nil {
				return "", err
			}
			body["kind"], body["projectId"] = "project", pr.ID
		} else {
			body["kind"] = "general"
		}
		if err := st.api(ctx, "POST", "/conversations", body, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("created the conversation “%s” with %d member(s)", title, len(members)), nil

	case "update_conversation":
		items, err := st.list(ctx, "/conversations?limit=200")
		if err != nil {
			return "", err
		}
		cv, err := resolve("conversation", argStr(a, "conversation"), items)
		if err != nil {
			return "", err
		}
		var did []string
		if t := argStr(a, "title"); t != "" {
			if err := st.api(ctx, "PATCH", "/conversations/"+cv.ID, map[string]any{"title": t}, nil); err != nil {
				return "", err
			}
			did = append(did, "renamed it to “"+t+"”")
		}
		if argHas(a, "members") {
			members, err := st.memberIDs(ctx, argList(a, "members"))
			if err != nil {
				return "", err
			}
			if err := st.api(ctx, "PUT", "/conversations/"+cv.ID+"/participants", map[string]any{"employeeIds": members}, nil); err != nil {
				return "", err
			}
			did = append(did, fmt.Sprintf("set %d member(s)", len(members)))
		}
		if len(did) == 0 {
			return "", fmt.Errorf("nothing to change")
		}
		return fmt.Sprintf("updated the conversation “%s”: %s", cv.label(), strings.Join(did, ", ")), nil

	case "delete_conversation":
		items, err := st.list(ctx, "/conversations?limit=200")
		if err != nil {
			return "", err
		}
		cv, err := resolve("conversation", argStr(a, "conversation"), items)
		if err != nil {
			return "", err
		}
		if cv.ID == st.run.ConversationID {
			return "", blocked("An employee cannot delete the conversation it is replying in.")
		}
		if err := st.api(ctx, "DELETE", "/conversations/"+cv.ID, nil, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("deleted the conversation “%s”", cv.label()), nil

	case "delete_task":
		id, title, err := st.findTask(ctx, a)
		if err != nil {
			return "", err
		}
		if err := st.api(ctx, "DELETE", "/tasks/"+id, nil, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("deleted the task “%s”", title), nil

	case "delete_artifact":
		items, err := st.list(ctx, "/artifacts?limit=200")
		if err != nil {
			return "", err
		}
		art, err := resolve("artifact", argStr(a, "artifact"), items)
		if err != nil {
			return "", err
		}
		if err := st.api(ctx, "DELETE", "/artifacts/"+art.ID, nil, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("deleted the artifact “%s”", art.label()), nil

	case "write_context":
		p, err := st.project(ctx, argStr(a, "project"))
		if err != nil {
			return "", err
		}
		body := map[string]any{"kind": argStr(a, "kind"), "title": argStr(a, "title"), "body": argStr(a, "body")}
		if err := st.api(ctx, "POST", "/projects/"+p.ID+"/context", body, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("saved a %s “%s” to the project context", argStr(a, "kind"), argStr(a, "title")), nil

	case "create_task":
		p, err := st.project(ctx, argStr(a, "project"))
		if err != nil {
			return "", err
		}
		body := map[string]any{"projectId": p.ID, "title": argStr(a, "title"), "description": argStr(a, "description"), "priority": argStr(a, "priority"), "dueDate": argStr(a, "dueDate")}
		if who := argStr(a, "assignee"); who != "" {
			e, err := st.employee(ctx, who)
			if err != nil {
				return "", err
			}
			body["assigneeId"] = e.ID
		}
		if err := st.api(ctx, "POST", "/tasks", body, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("created the task “%s”", argStr(a, "title")), nil

	case "update_task":
		return st.updateTask(ctx, a)

	case "create_artifact":
		body := map[string]any{"name": argStr(a, "name"), "type": argStr(a, "type"), "content": argStr(a, "content"),
			"conversationId": st.run.ConversationID, "authorEmployeeId": st.run.EmployeeID, "executionId": st.run.ExecutionID}
		if err := st.api(ctx, "POST", "/artifacts", body, nil); err != nil {
			return "", err
		}
		return fmt.Sprintf("saved the artifact “%s”", argStr(a, "name")), nil
	}
	return "", fmt.Errorf("“%s” is not an action Relay knows.", c.Name)
}

func firstErr(errs ...error) error {
	for _, e := range errs {
		if e != nil {
			return e
		}
	}
	return nil
}

// findTask resolves a task by id, or by title inside a project.
func (st *runState) findTask(ctx context.Context, a map[string]any) (id, title string, err error) {
	want := argStr(a, "task")
	if strings.HasPrefix(want, "tsk_") {
		return want, want, nil
	}
	p, err := st.project(ctx, argStr(a, "project"))
	if err != nil {
		return "", "", err
	}
	tasks, err := st.list(ctx, "/tasks?limit=200&projectId="+url.QueryEscape(p.ID))
	if err != nil {
		return "", "", err
	}
	t, err := resolve("task", want, tasks)
	if err != nil {
		return "", "", err
	}
	return t.ID, t.label(), nil
}

func (st *runState) updateTask(ctx context.Context, a map[string]any) (string, error) {
	id, title, err := st.findTask(ctx, a)
	if err != nil {
		return "", err
	}
	body := map[string]any{}
	for _, k := range []string{"status", "priority", "description", "dueDate"} {
		if argHas(a, k) {
			body[k] = argStr(a, k)
		}
	}
	if argHas(a, "assignee") {
		if who := argStr(a, "assignee"); who == "" {
			body["assigneeId"] = ""
		} else {
			e, err := st.employee(ctx, who)
			if err != nil {
				return "", err
			}
			body["assigneeId"] = e.ID
		}
	}
	if len(body) == 0 {
		return "", fmt.Errorf("nothing to change")
	}
	if err := st.api(ctx, "PATCH", "/tasks/"+id, body, nil); err != nil {
		return "", err
	}
	return fmt.Sprintf("updated the task “%s”", title), nil
}

// sendMessage posts a message from this employee to another in the current conversation, which starts that
// employee's run. Depth, count and "already busy" checks keep a chain of messages from running away with tokens.
func (st *runState) sendMessage(ctx context.Context, a map[string]any) (string, error) {
	if st.run.ConversationID == "" {
		return "", fmt.Errorf("there is no conversation to send the message in")
	}
	text := argStr(a, "message")
	if text == "" {
		return "", fmt.Errorf("message is required")
	}
	if st.depth+1 > st.pol.MaxDelegationDepth {
		return "", blocked("Messages between employees are limited to %d level(s) deep (Settings → Agent permissions).", st.pol.MaxDelegationDepth)
	}
	if st.messages >= st.pol.MaxMessagesPerRun {
		return "", blocked("Over the limit of %d messages to other employees per reply.", st.pol.MaxMessagesPerRun)
	}
	to, err := st.employee(ctx, argStr(a, "to"))
	if err != nil {
		return "", err
	}
	if to.ID == st.run.EmployeeID {
		return "", blocked("An employee cannot message themselves.")
	}
	conv := "/conversations/" + st.run.ConversationID
	var detail struct {
		Participants []namedRef `json:"participants"`
		Executions   []struct {
			EmployeeID string `json:"employeeId"`
			Status     string `json:"status"`
		} `json:"executions"`
	}
	if err := st.api(ctx, "GET", conv, nil, &detail); err != nil {
		return "", err
	}
	var ids []string
	member := false
	for _, p := range detail.Participants {
		ids = append(ids, p.ID)
		member = member || p.ID == to.ID
	}
	active, err := st.activeIn(ctx, to.ID)
	if err != nil {
		return "", err
	}
	if active {
		return "", blocked("%s is still working on something in this conversation.", to.Name)
	}
	if !member {
		if err := st.api(ctx, "PUT", conv+"/participants", map[string]any{"employeeIds": append(ids, to.ID)}, nil); err != nil {
			return "", err
		}
	}
	body := map[string]any{"content": text, "mentions": []string{to.ID}}
	if err := st.api(ctx, "POST", conv+"/messages", body, nil); err != nil {
		return "", err
	}
	st.messages++
	return fmt.Sprintf("sent a message to %s", to.Name), nil
}

// activeIn reports whether the employee has a run in progress in this conversation.
func (st *runState) activeIn(ctx context.Context, employeeID string) (bool, error) {
	var out struct {
		Items []struct {
			EmployeeID string `json:"employeeId"`
		} `json:"items"`
	}
	for _, status := range []string{"queued", "running", "blocked"} {
		if err := st.api(ctx, "GET", "/executions?status="+status+"&conversationId="+url.QueryEscape(st.run.ConversationID), nil, &out); err != nil {
			return false, err
		}
		for _, e := range out.Items {
			if e.EmployeeID == employeeID {
				return true, nil
			}
		}
	}
	return false, nil
}

// memberIDs resolves employee names to IDs and always includes the employee who is acting.
func (st *runState) memberIDs(ctx context.Context, names []string) ([]string, error) {
	ids, err := st.employeeIDs(ctx, names)
	if err != nil {
		return nil, err
	}
	for _, id := range ids {
		if id == st.run.EmployeeID {
			return ids, nil
		}
	}
	return append([]string{st.run.EmployeeID}, ids...), nil
}
