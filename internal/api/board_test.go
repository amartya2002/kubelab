package api_test

import "testing"

func TestBoardLabelsChecklistCommentsViewsAndRepeat(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	base := "/api/w/" + w
	proj := str(e.create(base+"/projects", map[string]any{"name": "Board"}), "id")
	lbl := str(e.create(base+"/projects/"+proj+"/labels", map[string]any{"name": "Bug", "color": "#ef4444"}), "id")
	e.ok(e.do("POST", base+"/projects/"+proj+"/labels", map[string]any{"name": "Bug"}), 409) // names are unique per project

	parent := str(e.create(base+"/tasks", map[string]any{"projectId": proj, "title": "Parent", "startDate": "2026-03-01", "dueDate": "2026-03-05", "estimateMinutes": 90, "labelIds": []string{lbl}}), "id")
	child := str(e.create(base+"/tasks", map[string]any{"projectId": proj, "title": "Child", "parentId": parent}), "id")
	e.ok(e.do("PATCH", base+"/tasks/"+parent, map[string]any{"parentId": child}), 422) // would loop

	chk := str(e.create(base+"/tasks/"+parent+"/checklist", map[string]any{"text": "Write it"}), "id")
	e.ok(e.do("PATCH", base+"/checklist/"+chk, map[string]any{"done": true}), 200)
	e.create(base+"/tasks/"+parent+"/comments", map[string]any{"body": "Looks good"})

	d := e.ok(e.do("GET", base+"/tasks/"+parent, nil), 200).Body
	if n := len(d["labels"].([]any)) + len(d["subtasks"].([]any)) + len(d["checklist"].([]any)) + len(d["comments"].([]any)); n != 4 {
		t.Fatalf("detail should carry 1 label, subtask, checklist item and comment: %v", d)
	}
	if str(d["task"].(map[string]any), "startDate") != "2026-03-01" {
		t.Fatalf("start date lost: %v", d["task"])
	}

	brd := str(e.create(base+"/boards", map[string]any{"name": "Everything", "projectIds": []string{proj}}), "id")
	meta := e.ok(e.do("GET", base+"/boards/"+brd, nil), 200).Body
	if len(meta["tasks"].([]any)) != 2 || len(meta["labels"].([]any)) != 1 || len(meta["labelLinks"].([]any)) != 1 || len(meta["counts"].([]any)) != 2 {
		t.Fatalf("board data: %v", meta)
	}
	e.ok(e.do("POST", base+"/boards", map[string]any{"name": "Empty"}), 422) // needs a project

	v := str(e.create(base+"/boards/"+brd+"/views", map[string]any{"name": "Bugs", "type": "list", "config": map[string]any{"filters": map[string]any{"label": lbl}}}), "id")
	e.ok(e.do("PATCH", base+"/views/"+v, map[string]any{"name": "Open bugs"}), 200)
	e.ok(e.do("DELETE", base+"/views/"+v, nil), 204)

	// Completing a repeating task creates the next one with shifted dates.
	e.ok(e.do("PATCH", base+"/tasks/"+parent, map[string]any{"recurrence": "weekly"}), 200)
	e.ok(e.do("PATCH", base+"/tasks/"+parent, map[string]any{"status": "done"}), 200)
	items := e.ok(e.do("GET", base+"/tasks?projectId="+proj, nil), 200).Body["items"].([]any)
	found := false
	for _, it := range items {
		m := it.(map[string]any)
		if str(m, "title") == "Parent" && str(m, "status") == "todo" {
			found = str(m, "dueDate") == "2026-03-12" && str(m, "startDate") == "2026-03-08"
		}
	}
	if !found {
		t.Fatalf("next weekly occurrence missing or wrong dates: %v", items)
	}

	e.ok(e.do("DELETE", base+"/labels/"+lbl, nil), 204)
	e.ok(e.do("DELETE", base+"/boards/"+brd, nil), 204)
}

func TestBoardsSpanProjectsAndFilterByLabelName(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	base := "/api/w/" + w
	a := str(e.create(base+"/projects", map[string]any{"name": "Alpha"}), "id")
	b := str(e.create(base+"/projects", map[string]any{"name": "Beta"}), "id")
	e.create(base+"/tasks", map[string]any{"projectId": a, "title": "A bug", "labelNames": []string{"Bug"}})
	e.create(base+"/tasks", map[string]any{"projectId": b, "title": "B bug", "labelNames": []string{"bug"}}) // same name, other project
	e.create(base+"/tasks", map[string]any{"projectId": b, "title": "B plain"})

	all := str(e.create(base+"/boards", map[string]any{"name": "All", "key": "al", "projectIds": []string{a, b}}), "id")
	bugs := str(e.create(base+"/boards", map[string]any{"name": "Bugs", "projectIds": []string{a, b}, "labelNames": []string{"BUG"}}), "id")
	if n := len(e.ok(e.do("GET", base+"/boards/"+all, nil), 200).Body["tasks"].([]any)); n != 3 {
		t.Fatalf("board over two projects should hold 3 tasks, got %d", n)
	}
	d := e.ok(e.do("GET", base+"/boards/"+bugs, nil), 200).Body
	if len(d["tasks"].([]any)) != 2 || len(d["labels"].([]any)) != 1 {
		t.Fatalf("label-scoped board should hold the 2 bug tasks and one merged label: %v", d)
	}
	list := e.ok(e.do("GET", base+"/boards", nil), 200).Body["items"].([]any)
	if len(list) != 2 || list[0].(map[string]any)["key"] != "AL" {
		t.Fatalf("board list: %v", list)
	}
	// A board label is created, renamed and removed in every project it covers.
	e.create(base+"/boards/"+all+"/labels", map[string]any{"name": "Urgent", "color": "#ef4444"})
	e.ok(e.do("PATCH", base+"/boards/"+all+"/labels/Urgent", map[string]any{"name": "Hot"}), 200)
	if n := len(e.ok(e.do("GET", base+"/projects/"+b+"/labels", nil), 200).Body["items"].([]any)); n != 2 { // bug + hot
		t.Fatalf("project B labels: %d", n)
	}
	e.ok(e.do("DELETE", base+"/boards/"+all+"/labels/Hot", nil), 204)
}
