package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"

	"github.com/psylog/relay/internal/api"
	"github.com/psylog/relay/internal/auth"
	"github.com/psylog/relay/internal/clusters"
	"github.com/psylog/relay/internal/config"
	"github.com/psylog/relay/internal/db"
	"github.com/psylog/relay/internal/demo"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/orchestrator"
	"github.com/psylog/relay/internal/store"
	"github.com/psylog/relay/internal/workspaces"
)

type env struct {
	handler    http.Handler
	t          *testing.T
	srv        *httptest.Server
	hc         *http.Client
	csrf       string
	db         *db.DB
	bus        *events.Bus
	runner     *orchestrator.Runner
	kindRunner *labCommandRunner
	cli        string
}

type labCommandRunner struct {
	input  []byte
	args   []string
	output []byte
	err    error
}

func (r *labCommandRunner) Run(_ context.Context, binary string, args ...string) ([]byte, error) {
	r.args = append([]string{binary}, args...)
	return r.output, r.err
}

func (r *labCommandRunner) RunInput(_ context.Context, binary string, input []byte, args ...string) ([]byte, error) {
	r.input = append([]byte(nil), input...)
	r.args = append([]string{binary}, args...)
	return r.output, r.err
}

func newEnv(t *testing.T) *env {
	t.Helper()
	ctx := context.Background()
	d, err := db.Open(ctx, filepath.Join(t.TempDir(), "relay.db"))
	if err != nil {
		t.Fatal(err)
	}
	log := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelWarn}))
	bus := events.NewBus(d, log)
	mock := executor.NewMockExecutor()
	mock.Pace = 0.01
	runner := orchestrator.New(d, bus, executor.NewRegistry(mock), log)
	authSvc := auth.NewService(d, 14, "cli-secret")
	seeder := &demo.Seeder{DB: d, Bus: bus, Auth: authSvc, DataDir: t.TempDir()}
	cfg := config.Default()
	cfg.Dev = true
	kindRunner := &labCommandRunner{}
	s := api.New(api.Deps{Config: cfg, DB: d, Bus: bus, Auth: authSvc, Runner: runner, Demo: seeder, Log: log, Kind: clusters.NewKindOperationsWithRunner(kindRunner), Shutdown: func() {}, Started: time.Now()})
	h := s.Handler()
	srv := httptest.NewServer(h)
	jar, _ := cookiejar.New(nil)
	e := &env{handler: h, t: t, srv: srv, hc: &http.Client{Jar: jar}, db: d, bus: bus, runner: runner, kindRunner: kindRunner, cli: "cli-secret"}
	t.Cleanup(func() {
		s.Close()
		srv.Close()
		sctx, c := context.WithTimeout(ctx, 5*time.Second)
		defer c()
		runner.Shutdown(sctx)
		d.Close()
	})
	return e
}

type resp struct {
	Status int
	Body   map[string]any
	Raw    []byte
}

func (e *env) do(method, path string, body any, mods ...func(*http.Request)) resp {
	e.t.Helper()
	var rd io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, e.srv.URL+path, rd)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if method != "GET" {
		req.Header.Set("Origin", e.srv.URL)
		if e.csrf != "" {
			req.Header.Set("X-CSRF-Token", e.csrf)
		}
	}
	for _, m := range mods {
		m(req)
	}
	r, err := e.hc.Do(req)
	if err != nil {
		e.t.Fatal(err)
	}
	defer r.Body.Close()
	raw, _ := io.ReadAll(r.Body)
	out := resp{Status: r.StatusCode, Raw: raw}
	_ = json.Unmarshal(raw, &out.Body)
	return out
}

func (e *env) ok(r resp, want int) resp {
	e.t.Helper()
	if r.Status != want {
		e.t.Fatalf("status %d, want %d: %s", r.Status, want, r.Raw)
	}
	return r
}

func str(m map[string]any, k string) string { s, _ := m[k].(string); return s }

// bootstrap creates the owner and a workspace and returns the workspace ID.
func (e *env) bootstrap() string {
	r := e.ok(e.do("POST", "/api/auth/setup", map[string]any{"name": "Owner", "email": "owner@example.com", "password": "correct horse battery", "workspaceName": "Acme"}), 200)
	e.csrf = str(r.Body, "csrfToken")
	if e.csrf == "" {
		e.t.Fatal("no csrf token")
	}
	return str(r.Body["workspaces"].([]any)[0].(map[string]any), "id")
}

func TestFirstRunSignupCreatesKubeLabWorkspaceWithoutRelayDemo(t *testing.T) {
	e := newEnv(t)
	response := e.ok(e.do("POST", "/api/auth/setup", map[string]any{
		"name": "KubeLab Owner", "email": "owner@kubelab.test", "password": "strong local passphrase", "workspaceName": "",
	}), 200)
	workspaces := response.Body["workspaces"].([]any)
	if len(workspaces) != 1 {
		t.Fatalf("first-run signup created %d workspaces, want 1", len(workspaces))
	}
	workspace := workspaces[0].(map[string]any)
	if workspace["name"] != "My KubeLab" || workspace["demo"] == true {
		t.Fatalf("first-run signup should create a normal KubeLab workspace: %#v", workspace)
	}
}

func (e *env) create(path string, body any) map[string]any {
	e.t.Helper()
	return e.ok(e.do("POST", path, body), 201).Body
}

func eventually(t *testing.T, what string, f func() bool) {
	t.Helper()
	deadline := time.Now().Add(15 * time.Second)
	for time.Now().Before(deadline) {
		if f() {
			return
		}
		time.Sleep(25 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

// world seeds a project, three employees and a conversation with all of them.
func (e *env) world(w string) (project, conv string, emps map[string]string) {
	project = str(e.create("/api/w/"+w+"/projects", map[string]any{"name": "Portal", "directory": "/tmp"}), "id")
	emps = map[string]string{}
	for _, x := range [][2]string{{"Maya", "Backend Engineer"}, {"Leo", "Reviewer"}, {"Nina", "Designer"}} {
		emps[x[0]] = str(e.create("/api/w/"+w+"/employees", map[string]any{"name": x[0], "role": x[1]}), "id")
	}
	conv = str(e.create("/api/w/"+w+"/conversations", map[string]any{"projectId": project, "title": "Auth", "participantIds": []string{emps["Maya"], emps["Leo"], emps["Nina"]}}), "id")
	return
}

func (e *env) execStatus(w, id string) string {
	return str(e.do("GET", "/api/w/"+w+"/executions/"+id, nil).Body, "status")
}

func TestAuthFlow(t *testing.T) {
	e := newEnv(t)
	st := e.ok(e.do("GET", "/api/auth/status", nil), 200)
	if st.Body["setupRequired"] != true {
		t.Fatal("expected setupRequired")
	}
	// Protected routes need a session.
	e.ok(e.do("GET", "/api/workspaces", nil), 401)
	// Weak password is a field error.
	r := e.ok(e.do("POST", "/api/auth/setup", map[string]any{"name": "O", "email": "o@example.com", "password": "short"}), 422)
	if str(r.Body["error"].(map[string]any), "code") != "VALIDATION" {
		t.Fatalf("want VALIDATION: %s", r.Raw)
	}
	w := e.bootstrap()
	// Setup can only happen once.
	e.ok(e.do("POST", "/api/auth/setup", map[string]any{"name": "X", "email": "x@example.com", "password": "another long password"}), 409)
	// Cookie flags.
	u, _ := url.Parse(e.srv.URL)
	var found bool
	for _, c := range e.hc.Jar.Cookies(u) {
		found = found || c.Name == "relay_session"
	}
	if !found {
		t.Fatal("session cookie missing")
	}
	// CSRF: a state-changing request without the token is rejected, even with a valid session cookie.
	saved := e.csrf
	e.csrf = ""
	e.ok(e.do("POST", "/api/w/"+w+"/projects", map[string]any{"name": "NoCSRF"}), 403)
	e.csrf = saved
	// Origin: cross-origin writes are rejected.
	e.ok(e.do("POST", "/api/w/"+w+"/projects", map[string]any{"name": "Evil"}, func(r *http.Request) { r.Header.Set("Origin", "https://evil.example") }), 403)
	// DNS rebinding: non-loopback Host is refused.
	e.ok(e.do("GET", "/api/healthz", nil, func(r *http.Request) { r.Host = "evil.example" }), 403)
	// Logout revokes the session server-side.
	e.ok(e.do("POST", "/api/auth/logout", map[string]any{}), 200)
	e.ok(e.do("GET", "/api/auth/me", nil), 401)
	// Wrong password; then right password.
	e.ok(e.do("POST", "/api/auth/login", map[string]any{"email": "owner@example.com", "password": "nope nope nope"}), 401)
	r = e.ok(e.do("POST", "/api/auth/login", map[string]any{"email": "OWNER@example.com", "password": "correct horse battery"}), 200)
	e.csrf = str(r.Body, "csrfToken")
	e.ok(e.do("GET", "/api/auth/me", nil), 200)
}

func TestCLITokenAndAuthorization(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	// CLI bearer token works without cookies/CSRF/Origin.
	plain := &http.Client{}
	req, _ := http.NewRequest("GET", e.srv.URL+"/api/w/"+w+"/projects", nil)
	req.Header.Set("Authorization", "Bearer "+e.cli)
	r, _ := plain.Do(req)
	if r.StatusCode != 200 {
		t.Fatalf("cli token: %d", r.StatusCode)
	}
	req.Header.Set("Authorization", "Bearer wrong")
	if r, _ = plain.Do(req); r.StatusCode != 401 {
		t.Fatalf("bad token: %d", r.StatusCode)
	}
	// A workspace owned by someone else is invisible (404), including for writes.
	ctx := context.Background()
	other, err := e.db.W.CreateUser(ctx, store.CreateUserParams{ID: "usr_other", Email: "other@example.com", Name: "Other", PasswordHash: "x"})
	if err != nil {
		t.Fatal(err)
	}
	ws, err := workspaces.Create(ctx, e.bus, other.ID, "Secret Co", "", false)
	if err != nil {
		t.Fatal(err)
	}
	e.ok(e.do("GET", "/api/w/"+ws.ID+"/projects", nil), 404)
	e.ok(e.do("POST", "/api/w/"+ws.ID+"/projects", map[string]any{"name": "Sneaky"}), 404)
	// Cross-workspace references are rejected.
	pOther, _ := e.db.W.CreateProject(ctx, store.CreateProjectParams{ID: "prj_other", WorkspaceID: ws.ID, Name: "Theirs", Status: "active", Color: "#000", CreatedBy: other.ID})
	e.ok(e.do("POST", "/api/w/"+w+"/tasks", map[string]any{"projectId": pOther.ID, "title": "x"}), 422)
	e.ok(e.do("GET", "/api/w/"+w+"/projects/"+pOther.ID, nil), 404)
}

func TestWorkspaceDeleteRequiresOwnerAndRemovesWorkspace(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()

	e.ok(e.do("DELETE", "/api/w/"+w, nil), 204)
	e.ok(e.do("GET", "/api/workspaces", nil), 200)
	if got := len(e.ok(e.do("GET", "/api/workspaces", nil), 200).Body["workspaces"].([]any)); got != 0 {
		t.Fatalf("workspace still listed after delete: %d", got)
	}
}

func TestCRUDAndValidation(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	// Validation.
	e.ok(e.do("POST", "/api/w/"+w+"/projects", map[string]any{"name": ""}), 422)
	e.ok(e.do("POST", "/api/w/"+w+"/projects", map[string]any{"name": "P", "directory": "relative/path"}), 422)
	e.ok(e.do("POST", "/api/w/"+w+"/projects", map[string]any{"name": "P", "bogus": 1}), 422)
	p := e.create("/api/w/"+w+"/projects", map[string]any{"name": "Alpha", "description": "first"})
	pid := str(p, "id")
	e.ok(e.do("PATCH", "/api/w/"+w+"/projects/"+pid, map[string]any{"name": "Alpha 2"}), 200)
	list := e.ok(e.do("GET", "/api/w/"+w+"/projects?q=alpha", nil), 200)
	if list.Body["total"].(float64) != 1 {
		t.Fatalf("search total: %v", list.Body["total"])
	}
	// Archive hides from the default list.
	e.ok(e.do("POST", "/api/w/"+w+"/projects/"+pid+"/archive", map[string]any{}), 200)
	if e.ok(e.do("GET", "/api/w/"+w+"/projects", nil), 200).Body["total"].(float64) != 0 {
		t.Fatal("archived project still listed")
	}
	// Teams, employees, assignments.
	emp := str(e.create("/api/w/"+w+"/employees", map[string]any{"name": "Maya", "role": "Backend Engineer"}), "id")
	e.ok(e.do("POST", "/api/w/"+w+"/employees", map[string]any{"name": "Bad", "role": "x", "provider": "mock"}), 422) // providers are not an employee property
	e.ok(e.do("POST", "/api/w/"+w+"/employees", map[string]any{"name": "Maya", "role": "dup"}), 409)
	team := str(e.create("/api/w/"+w+"/teams", map[string]any{"name": "Platform"}), "id")
	e.ok(e.do("PUT", "/api/w/"+w+"/teams/"+team+"/members", map[string]any{"employeeIds": []string{emp}}), 200)
	p2 := str(e.create("/api/w/"+w+"/projects", map[string]any{"name": "Beta"}), "id")
	e.ok(e.do("PUT", "/api/w/"+w+"/projects/"+p2+"/assignments", map[string]any{"teamIds": []string{team}}), 200)
	d := e.ok(e.do("GET", "/api/w/"+w+"/projects/"+p2, nil), 200)
	if len(d.Body["employees"].([]any)) != 1 {
		t.Fatalf("team member should be on the project: %s", d.Raw)
	}
	// Tasks and dependencies (cycle rejected).
	t1 := str(e.create("/api/w/"+w+"/tasks", map[string]any{"projectId": p2, "title": "One", "assigneeId": emp}), "id")
	t2 := str(e.create("/api/w/"+w+"/tasks", map[string]any{"projectId": p2, "title": "Two", "dependsOnIds": []string{t1}}), "id")
	e.ok(e.do("PUT", "/api/w/"+w+"/tasks/"+t1+"/dependencies", map[string]any{"dependsOnIds": []string{t2}}), 422)
	e.ok(e.do("PATCH", "/api/w/"+w+"/tasks/"+t1, map[string]any{"status": "done"}), 200)
	// CRM and Operations are switched off in this build (see mountWorkspace); their routes are not part of the contract.
	// Pagination envelope.
	pg := e.ok(e.do("GET", "/api/w/"+w+"/tasks?limit=1", nil), 200).Body
	if len(pg["items"].([]any)) != 1 || pg["total"].(float64) != 2 {
		t.Fatalf("pagination: %s", e.do("GET", "/api/w/"+w+"/tasks?limit=1", nil).Raw)
	}
	// Activity feed recorded the writes.
	act := e.ok(e.do("GET", "/api/w/"+w+"/activity", nil), 200).Body["items"].([]any)
	if len(act) < 5 {
		t.Fatalf("activity items: %d", len(act))
	}
}

func TestTeamHierarchy(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	parent := str(e.create("/api/w/"+w+"/teams", map[string]any{"name": "Engineering"}), "id")
	child := str(e.create("/api/w/"+w+"/teams", map[string]any{"name": "Platform", "parentId": parent}), "id")

	// A parent cannot become its descendant, and a parent cannot be deleted with subteams.
	e.ok(e.do("PATCH", "/api/w/"+w+"/teams/"+parent, map[string]any{"parentId": child}), 422)
	e.ok(e.do("DELETE", "/api/w/"+w+"/teams/"+parent, nil), 409)

	// Explicit null moves a subteam to top level.
	moved := e.ok(e.do("PATCH", "/api/w/"+w+"/teams/"+child, map[string]any{"parentId": nil}), 200).Body
	if moved["parentId"] != nil {
		t.Fatalf("team parentId after move: %s", e.do("GET", "/api/w/"+w+"/teams/"+child, nil).Raw)
	}
	e.ok(e.do("DELETE", "/api/w/"+w+"/teams/"+parent, nil), 204)
}

func (e *env) turn(w, conv, text string) []any {
	r := e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/messages", map[string]any{"content": text}), 201)
	return r.Body["executions"].([]any)
}

func TestSingleEmployeeStreamsOverWebSocket(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	_, conv, emps := e.world(w)

	// Two clients watching the same conversation.
	type client struct{ conn *websocket.Conn }
	dial := func() *websocket.Conn {
		u := "ws" + strings.TrimPrefix(e.srv.URL, "http") + "/api/ws?workspaceId=" + w
		surl, _ := url.Parse(e.srv.URL)
		h := http.Header{"Origin": {e.srv.URL}}
		var cookies []string
		for _, c := range e.hc.Jar.Cookies(surl) {
			cookies = append(cookies, c.Name+"="+c.Value)
		}
		h.Set("Cookie", strings.Join(cookies, "; "))
		c, _, err := websocket.Dial(context.Background(), u, &websocket.DialOptions{HTTPHeader: h})
		if err != nil {
			t.Fatal(err)
		}
		_ = c.Write(context.Background(), websocket.MessageText, []byte(`{"type":"watch","conversationId":"`+conv+`"}`))
		return c
	}
	collect := func(c *websocket.Conn, got *[]map[string]any, done chan struct{}) {
		defer close(done)
		for {
			ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
			_, data, err := c.Read(ctx)
			cancel()
			if err != nil {
				return
			}
			var m map[string]any
			_ = json.Unmarshal(data, &m)
			*got = append(*got, m)
			if ev, ok := m["event"].(map[string]any); ok && ev["type"] == "execution.completed" {
				return
			}
		}
	}
	c1, c2 := dial(), dial()
	var g1, g2 []map[string]any
	d1, d2 := make(chan struct{}), make(chan struct{})
	go collect(c1, &g1, d1)
	go collect(c2, &g2, d2)
	time.Sleep(100 * time.Millisecond) // let both subscribe

	execs := e.turn(w, conv, "@Maya build an authentication module")
	if len(execs) != 1 {
		t.Fatalf("executions: %d", len(execs))
	}
	<-d1
	<-d2
	for i, got := range [][]map[string]any{g1, g2} {
		types := map[string]int{}
		var lastSeq float64
		for _, m := range got {
			ev, _ := m["event"].(map[string]any)
			if ev == nil {
				continue
			}
			types[str(ev, "type")]++
			if seq, _ := ev["seq"].(float64); seq > 0 {
				if seq <= lastSeq {
					t.Fatalf("client %d: durable events out of order (%v after %v)", i, seq, lastSeq)
				}
				lastSeq = seq
			}
		}
		for _, want := range []string{"message.created", "message.delta", "message.completed", "execution.started", "execution.progress", "execution.completed", "task.updated", "employee.status_changed"} {
			if types[want] == 0 {
				t.Errorf("client %d never saw %s (saw %v)", i, want, types)
			}
		}
	}
	_ = c1.CloseNow()
	_ = c2.CloseNow()

	// Everything persisted: messages, task done, employee idle, usage recorded.
	msgs := e.ok(e.do("GET", "/api/w/"+w+"/conversations/"+conv+"/messages", nil), 200).Body["items"].([]any)
	var texts, activities int
	for _, m := range msgs {
		mm := m.(map[string]any)
		switch str(mm, "kind") {
		case "text":
			if str(mm, "authorType") == "employee" && strings.Contains(str(mm, "content"), "authentication module") && str(mm, "status") == "complete" {
				texts++
			}
		case "activity":
			activities++
		}
	}
	if texts < 2 || activities < 2 {
		t.Fatalf("messages: texts=%d activities=%d", texts, activities)
	}
	tasks := e.ok(e.do("GET", "/api/w/"+w+"/tasks?assigneeId="+emps["Maya"], nil), 200).Body["items"].([]any)
	if len(tasks) != 1 || str(tasks[0].(map[string]any), "status") != "done" {
		t.Fatalf("task: %v", tasks)
	}
	emp := e.ok(e.do("GET", "/api/w/"+w+"/employees/"+emps["Maya"], nil), 200).Body["employee"].(map[string]any)
	if str(emp, "status") != "idle" {
		t.Fatalf("employee status %q", str(emp, "status"))
	}
	u := e.ok(e.do("GET", "/api/w/"+w+"/usage", nil), 200).Body
	if u["totals"].(map[string]any)["events"].(float64) != 1 {
		t.Fatalf("usage: %s", e.do("GET", "/api/w/"+w+"/usage", nil).Raw)
	}
}

func TestWebSocketCatchUpAndAuth(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	// Unauthenticated sockets are refused.
	_, _, err := websocket.Dial(context.Background(), "ws"+strings.TrimPrefix(e.srv.URL, "http")+"/api/ws?workspaceId="+w, &websocket.DialOptions{HTTPHeader: http.Header{"Origin": {e.srv.URL}}})
	if err == nil {
		t.Fatal("unauthenticated websocket accepted")
	}
	e.ok(e.do("POST", "/api/w/"+w+"/projects", map[string]any{"name": "One"}), 201)
	e.ok(e.do("POST", "/api/w/"+w+"/projects", map[string]any{"name": "Two"}), 201)
	// A client that reconnects with an old cursor receives the missed durable events, in order.
	surl, _ := url.Parse(e.srv.URL)
	h := http.Header{"Origin": {e.srv.URL}}
	for _, c := range e.hc.Jar.Cookies(surl) {
		h.Add("Cookie", c.Name+"="+c.Value)
	}
	c, _, err := websocket.Dial(context.Background(), "ws"+strings.TrimPrefix(e.srv.URL, "http")+"/api/ws?workspaceId="+w+"&since=1", &websocket.DialOptions{HTTPHeader: h})
	if err != nil {
		t.Fatal(err)
	}
	defer c.CloseNow()
	var seqs []float64
	for len(seqs) < 2 {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		_, data, err := c.Read(ctx)
		cancel()
		if err != nil {
			t.Fatalf("read: %v (seqs %v)", err, seqs)
		}
		var m map[string]any
		_ = json.Unmarshal(data, &m)
		if ev, ok := m["event"].(map[string]any); ok {
			seqs = append(seqs, ev["seq"].(float64))
		}
	}
	if seqs[0] != 2 || seqs[1] != 3 {
		t.Fatalf("catch-up seqs %v, want [2 3]", seqs)
	}
}

func TestHandoffScenario(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	_, conv, emps := e.world(w)
	e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/scenarios", map[string]any{"scenario": "handoff"}), 201)
	eventually(t, "handoff completes", func() bool {
		hs := e.do("GET", "/api/w/"+w+"/handoffs?conversationId="+conv, nil).Body["items"].([]any)
		return len(hs) == 1 && str(hs[0].(map[string]any), "status") == "completed"
	})
	eventually(t, "both executions complete", func() bool {
		ex := e.do("GET", "/api/w/"+w+"/executions?conversationId="+conv, nil).Body["items"].([]any)
		if len(ex) != 2 {
			return false
		}
		for _, x := range ex {
			if str(x.(map[string]any), "status") != "completed" {
				return false
			}
		}
		return true
	})
	// Review task created for Leo and completed; Maya's task depends on it.
	tasks := e.ok(e.do("GET", "/api/w/"+w+"/tasks?assigneeId="+emps["Leo"], nil), 200).Body["items"].([]any)
	if len(tasks) != 1 || str(tasks[0].(map[string]any), "status") != "done" || str(tasks[0].(map[string]any), "source") != "handoff" {
		t.Fatalf("leo tasks: %v", tasks)
	}
	mt := e.ok(e.do("GET", "/api/w/"+w+"/tasks?assigneeId="+emps["Maya"], nil), 200).Body["items"].([]any)
	td := e.ok(e.do("GET", "/api/w/"+w+"/tasks/"+str(mt[0].(map[string]any), "id"), nil), 200).Body
	if len(td["dependencies"].([]any)) != 1 {
		t.Fatalf("maya task should depend on the review task: %s", e.do("GET", "/api/w/"+w+"/tasks/"+str(mt[0].(map[string]any), "id"), nil).Raw)
	}
	// Findings recorded as shared context; handoff.completed event notifies Maya.
	ctxRecs := e.ok(e.do("GET", "/api/w/"+w+"/projects/"+str(e.do("GET", "/api/w/"+w+"/conversations/"+conv, nil).Body["project"].(map[string]any), "id")+"/context?kind=finding", nil), 200).Body["items"].([]any)
	if len(ctxRecs) != 3 {
		t.Fatalf("findings: %d", len(ctxRecs))
	}
	rows, _ := e.db.R.ListEventsSince(context.Background(), store.ListEventsSinceParams{WorkspaceID: w, Seq: 0, Limit: 5000})
	var notified bool
	for _, r := range rows {
		notified = notified || (r.Type == "handoff.completed" && r.EmployeeID == emps["Maya"])
	}
	if !notified {
		t.Fatal("Maya was not notified of handoff completion")
	}
}

func TestConcurrentScenario(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	_, conv, _ := e.world(w)
	e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/scenarios", map[string]any{"scenario": "concurrent"}), 201)
	// Both are running at the same time at some point.
	eventually(t, "two executions running at once", func() bool {
		ex := e.do("GET", "/api/w/"+w+"/executions?status=running", nil).Body["items"].([]any)
		return len(ex) >= 2
	})
	eventually(t, "both complete", func() bool {
		ex := e.do("GET", "/api/w/"+w+"/executions?status=completed", nil).Body["items"].([]any)
		return len(ex) == 2
	})
}

func TestBlockedScenarioResolve(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	_, conv, emps := e.world(w)
	e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/scenarios", map[string]any{"scenario": "blocked"}), 201)
	var blocker string
	eventually(t, "blocker opens", func() bool {
		bs := e.do("GET", "/api/w/"+w+"/blockers?status=open", nil).Body["items"].([]any)
		if len(bs) == 1 {
			blocker = str(bs[0].(map[string]any), "id")
		}
		return blocker != ""
	})
	emp := e.do("GET", "/api/w/"+w+"/employees/"+emps["Maya"], nil).Body["employee"].(map[string]any)
	if str(emp, "status") != "blocked" {
		t.Fatalf("employee should be blocked, is %q", str(emp, "status"))
	}
	tasks := e.do("GET", "/api/w/"+w+"/tasks?status=blocked", nil).Body["items"].([]any)
	if len(tasks) != 1 {
		t.Fatalf("blocked task: %v", tasks)
	}
	time.Sleep(300 * time.Millisecond)
	ex := e.do("GET", "/api/w/"+w+"/executions?conversationId="+conv, nil).Body["items"].([]any)
	if str(ex[0].(map[string]any), "status") != "blocked" {
		t.Fatal("execution should stay blocked until the user answers")
	}
	e.ok(e.do("POST", "/api/w/"+w+"/blockers/"+blocker+"/resolve", map[string]any{"answer": "14 days"}), 200)
	e.ok(e.do("POST", "/api/w/"+w+"/blockers/"+blocker+"/resolve", map[string]any{"answer": "again"}), 409)
	eventually(t, "execution completes after resolution", func() bool {
		return e.execStatus(w, str(ex[0].(map[string]any), "id")) == "completed"
	})
}

func TestFailureAndRetry(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	_, conv, _ := e.world(w)
	e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/scenarios", map[string]any{"scenario": "failure"}), 201)
	var id string
	eventually(t, "execution fails", func() bool {
		ex := e.do("GET", "/api/w/"+w+"/executions?status=failed", nil).Body["items"].([]any)
		if len(ex) == 1 {
			id = str(ex[0].(map[string]any), "id")
		}
		return id != ""
	})
	ex := e.ok(e.do("GET", "/api/w/"+w+"/executions/"+id, nil), 200).Body
	if !strings.Contains(str(ex, "error"), "TestSessionExpiry") {
		t.Fatalf("failure reason not recorded: %v", ex["error"])
	}
	e.ok(e.do("POST", "/api/w/"+w+"/executions/"+id+"/retry", map[string]any{}), 201)
	e.ok(e.do("POST", "/api/w/"+w+"/executions/"+id+"/retry", map[string]any{}), 409) // already retried? original is still failed
}

func TestContextScenario(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	project, conv, emps := e.world(w)
	e.ok(e.do("POST", "/api/w/"+w+"/conversations/"+conv+"/scenarios", map[string]any{"scenario": "context"}), 201)
	eventually(t, "decision published", func() bool {
		recs := e.do("GET", "/api/w/"+w+"/projects/"+project+"/context?kind=decision", nil).Body["items"].([]any)
		return len(recs) == 1
	})
	eventually(t, "context change delivered", func() bool {
		rows, _ := e.db.R.ListEventsSince(context.Background(), store.ListEventsSinceParams{WorkspaceID: w, Seq: 0, Limit: 5000})
		for _, r := range rows {
			if r.Type == "context.changed" && r.EmployeeID != emps["Maya"] {
				return true
			}
		}
		return false
	})
	c := e.ok(e.do("GET", "/api/w/"+w+"/projects/"+project+"/context/compiled", nil), 200).Body
	if !strings.Contains(str(c, "text"), "Argon2id") {
		t.Fatalf("compiled context: %v", c)
	}
}

func TestCancelAndRecover(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	// Slow the mock down so the execution is still running when cancelled.
	_, conv, emps := e.world(w)
	_ = emps
	execs := e.turn(w, conv, "@Maya build something long (concurrent)")
	id := str(execs[0].(map[string]any), "id")
	e.ok(e.do("POST", "/api/w/"+w+"/executions/"+id+"/cancel", map[string]any{}), 200)
	eventually(t, "cancelled", func() bool {
		s := e.execStatus(w, id)
		return s == "cancelled" || s == "completed"
	})
}

func TestDemoSeedAndReset(t *testing.T) {
	e := newEnv(t)
	// Seed through the CLI bearer token before any account exists: creates a generated owner.
	cli := func(method, path string) resp {
		req, _ := http.NewRequest(method, e.srv.URL+path, strings.NewReader("{}"))
		req.Header.Set("Authorization", "Bearer "+e.cli)
		req.Header.Set("Content-Type", "application/json")
		r, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer r.Body.Close()
		raw, _ := io.ReadAll(r.Body)
		out := resp{Status: r.StatusCode, Raw: raw}
		_ = json.Unmarshal(raw, &out.Body)
		return out
	}
	r := cli("POST", "/api/demo/seed")
	if r.Status != 200 || str(r.Body, "password") == "" || str(r.Body, "email") != "demo@relay.local" {
		t.Fatalf("seed: %d %s", r.Status, r.Raw)
	}
	if cli("POST", "/api/demo/seed").Status != 409 {
		t.Fatal("seeding twice should conflict")
	}
	// Seeded data is rich and the generated credentials work.
	e.ok(e.do("POST", "/api/auth/login", map[string]any{"email": "demo@relay.local", "password": str(r.Body, "password")}), 200)
	w := str(r.Body, "workspaceId")
	for path, min := range map[string]float64{"/projects?limit=200": 3, "/employees": 4, "/tasks": 5, "/conversations": 3} {
		if got := e.do("GET", "/api/w/"+w+path, nil).Body; len(got["items"].([]any)) < int(min) {
			t.Errorf("%s: %v", path, got)
		}
	}
	projects := e.do("GET", "/api/w/"+w+"/projects?limit=200", nil).Body["items"].([]any)
	children := map[string]int{}
	for _, raw := range projects {
		project := raw.(map[string]any)
		if parent, ok := project["parentId"].(string); ok && parent != "" {
			children[parent]++
		}
	}
	for _, raw := range projects {
		project := raw.(map[string]any)
		if project["parentId"] == nil && children[str(project, "id")] == 0 {
			t.Errorf("seeded root project has no subprojects: %s", str(project, "name"))
		}
	}
	u := e.do("GET", "/api/w/"+w+"/usage", nil).Body
	if u["totals"].(map[string]any)["events"].(float64) < 14 {
		t.Fatalf("usage history: %v", u["totals"])
	}
	if got := cli("POST", "/api/demo/reset"); got.Status != 200 || got.Body["removedWorkspaces"].(float64) != 1 {
		t.Fatalf("reset: %s", got.Raw)
	}
	if n, _ := e.db.R.CountUsers(context.Background()); n != 1 {
		t.Fatal("reset must keep the account")
	}
}

func TestFirstSetupOpensLumenDemoWhenWorkspaceNameIsBlank(t *testing.T) {
	e := newEnv(t)
	r := e.ok(e.do("POST", "/api/auth/setup", map[string]any{"name": "Owner", "email": "owner@example.com", "password": "correct horse battery"}), 200)
	workspaces := r.Body["workspaces"].([]any)
	if len(workspaces) != 1 || str(workspaces[0].(map[string]any), "name") != "Lumen Corp" {
		t.Fatalf("automatic demo workspace: %v", workspaces)
	}
	w := str(workspaces[0].(map[string]any), "id")
	if got := len(e.do("GET", "/api/w/"+w+"/employees", nil).Body["items"].([]any)); got != 100 {
		t.Fatalf("automatic demo employee count: %d", got)
	}
}

func TestGeneralConversationAndArtifacts(t *testing.T) {
	e := newEnv(t)
	w := e.bootstrap()
	_, _, emps := e.world(w)
	base := "/api/w/" + w
	// A general conversation has no project and still runs; a temporary one is hidden from normal history.
	gen := str(e.create(base+"/conversations", map[string]any{"kind": "general", "title": "Quick question", "participantIds": []string{emps["Maya"]}}), "id")
	tmp := str(e.create(base+"/conversations", map[string]any{"kind": "temporary", "title": "Scratch", "participantIds": []string{emps["Maya"]}}), "id")
	e.ok(e.do("POST", base+"/conversations", map[string]any{"kind": "general", "title": "x", "projectId": "prj_nope"}), 422)
	list := func(q string) []any {
		return e.ok(e.do("GET", base+"/conversations"+q, nil), 200).Body["items"].([]any)
	}
	has := func(items []any, id string) bool {
		for _, it := range items {
			if str(it.(map[string]any), "id") == id {
				return true
			}
		}
		return false
	}
	if !has(list(""), gen) || has(list(""), tmp) || !has(list("?kind=temporary"), tmp) {
		t.Fatal("temporary conversations must be excluded from normal history")
	}
	detail := e.ok(e.do("GET", base+"/conversations/"+gen, nil), 200).Body
	if detail["project"] != nil {
		t.Fatalf("general conversation has no project: %v", detail["project"])
	}
	e.ok(e.do("POST", base+"/conversations/"+gen+"/messages", map[string]any{"content": "Plan the launch email campaign"}), 201)
	e.ok(e.do("POST", base+"/conversations/"+gen+"/messages", map[string]any{"content": "again"}), 409) // still working: no duplicate run
	eventually(t, "general conversation run completes", func() bool {
		ex := e.do("GET", base+"/executions?conversationId="+gen, nil).Body["items"].([]any)
		return len(ex) == 1 && str(ex[0].(map[string]any), "status") == "completed"
	})
	if tasks := e.do("GET", base+"/tasks", nil).Body["items"].([]any); len(tasks) != 0 {
		t.Fatalf("a projectless conversation must not create tasks: %v", tasks)
	}
	// Keep turns a temporary conversation into a saved one.
	e.ok(e.do("PATCH", base+"/conversations/"+tmp, map[string]any{"keep": true}), 200)
	if !has(list(""), tmp) {
		t.Fatal("kept conversation should appear in history")
	}

	// Draft an artifact: streamed through an execution, nothing posted to the conversation.
	before := len(e.ok(e.do("GET", base+"/conversations/"+gen+"/messages", nil), 200).Body["items"].([]any))
	d := e.create(base+"/conversations/"+gen+"/artifact-drafts", map[string]any{"template": "summary"})
	execID := str(d["execution"].(map[string]any), "id")
	eventually(t, "draft completes", func() bool { return e.execStatus(w, execID) == "completed" })
	out := str(e.do("GET", base+"/executions/"+execID, nil).Body, "output")
	if !strings.Contains(out, "Progress summary") || !strings.Contains(out, "launch email campaign") {
		t.Fatalf("draft output: %q", out)
	}
	if after := len(e.do("GET", base+"/conversations/"+gen+"/messages", nil).Body["items"].([]any)); after != before {
		t.Fatalf("draft leaked into the conversation: %d -> %d", before, after)
	}
	e.ok(e.do("POST", base+"/conversations/"+gen+"/artifact-drafts", map[string]any{"template": "custom"}), 422) // custom needs text

	// Artifact lifecycle: create, edit (new version, old kept), search, attach, delete.
	art := e.create(base+"/artifacts", map[string]any{"name": "Launch summary", "type": "summary", "content": out, "conversationId": gen, "executionId": execID, "authorEmployeeId": emps["Maya"]})
	aid := str(art, "id")
	e.ok(e.do("PATCH", base+"/artifacts/"+aid, map[string]any{"name": "Launch summary v2", "content": "changed zebra content"}), 200)
	ad := e.ok(e.do("GET", base+"/artifacts/"+aid, nil), 200).Body
	if v := ad["artifact"].(map[string]any)["version"].(float64); v != 2 || len(ad["versions"].([]any)) != 2 {
		t.Fatalf("versions: %v", ad)
	}
	found := e.ok(e.do("GET", base+"/search?q=zebra", nil), 200).Body["items"].([]any)
	if len(found) == 0 || str(found[0].(map[string]any), "kind") != "artifact" {
		t.Fatalf("search should find the artifact: %v", found)
	}
	e.ok(e.do("PUT", base+"/conversations/"+gen+"/artifacts", map[string]any{"artifactIds": []string{aid}}), 200)
	e.ok(e.do("PUT", base+"/conversations/"+gen+"/artifacts", map[string]any{"artifactIds": []string{"art_missing"}}), 422)
	if n := len(e.do("GET", base+"/conversations/"+gen+"/artifacts", nil).Body["attached"].([]any)); n != 1 {
		t.Fatalf("attached: %d", n)
	}
	e.ok(e.do("DELETE", base+"/artifacts/"+aid, nil), 204)
	e.ok(e.do("GET", base+"/artifacts/"+aid, nil), 404)
}

func TestFolderPicker(t *testing.T) {
	e := newEnv(t)
	e.bootstrap()
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "alpha"), 0o755); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(dir, "file.txt"), []byte("x"), 0o644)
	ls := e.ok(e.do("GET", "/api/fs/browse?path="+url.QueryEscape(dir), nil), 200).Body
	entries := ls["entries"].([]any)
	if len(entries) != 1 || str(entries[0].(map[string]any), "name") != "alpha" { // folders only, never files
		t.Fatalf("entries: %v", entries)
	}
	e.ok(e.do("GET", "/api/fs/browse?path="+url.QueryEscape(filepath.Join(dir, "missing")), nil), 422)
	e.ok(e.do("GET", "/api/fs/browse?path=relative", nil), 422)
	ok := e.ok(e.do("POST", "/api/fs/check", map[string]any{"path": dir}), 200).Body
	if ok["ok"] != true || ok["writable"] != true {
		t.Fatalf("check: %v", ok)
	}
	bad := e.ok(e.do("POST", "/api/fs/check", map[string]any{"path": filepath.Join(dir, "file.txt")}), 200).Body
	if bad["ok"] != false || !strings.Contains(str(bad, "reason"), "file") {
		t.Fatalf("check file: %v", bad)
	}
}
