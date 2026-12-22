package api_test

import (
	"encoding/json"
	"net/http"
	"sort"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"

	apispec "github.com/psylog/relay/api"
)

// Every route the server registers under /api must be documented in api/openapi.json, and the other way round.
func TestOpenAPIMatchesRoutes(t *testing.T) {
	e := newEnv(t)
	_ = e
	var doc struct {
		Paths map[string]map[string]json.RawMessage `json:"paths"`
	}
	if err := json.Unmarshal(apispec.JSON, &doc); err != nil {
		t.Fatal(err)
	}
	want := map[string]bool{}
	for p, ms := range doc.Paths {
		for m := range ms {
			want[strings.ToUpper(m)+" "+p] = true
		}
	}
	r, ok := e.handler.(chi.Routes)
	if !ok {
		t.Fatalf("handler is %T, not chi.Routes", e.handler)
	}
	have := map[string]bool{}
	_ = chi.Walk(r, func(method, route string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
		route = strings.TrimSuffix(route, "/")
		route = strings.ReplaceAll(route, "/*", "")
		if strings.HasPrefix(route, "/api/") && route != "/api/healthz" && method != "HEAD" {
			have[method+" "+route] = true
		}
		return nil
	})
	if len(have) < 90 {
		t.Fatalf("only %d routes walked", len(have))
	}
	var missing, extra []string
	for k := range have {
		if !want[k] {
			missing = append(missing, k)
		}
	}
	for k := range want {
		// CRM and Operations stay documented but are not mounted (switched off in mountWorkspace).
		if !have[k] && !strings.Contains(k, "/crm/") && !strings.Contains(k, "/ops/") {
			extra = append(extra, k)
		}
	}
	sort.Strings(missing)
	sort.Strings(extra)
	if len(missing) > 0 {
		t.Errorf("routes missing from openapi.json:\n  %s", strings.Join(missing, "\n  "))
	}
	if len(extra) > 0 {
		t.Errorf("openapi.json paths with no route:\n  %s", strings.Join(extra, "\n  "))
	}
}
