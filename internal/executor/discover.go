package executor

import (
	"context"
	"encoding/json"
	"os/exec"
	"sort"
	"strings"
	"sync"
	"time"
)

// Model lists come from the installed CLIs themselves so users see what they can really run.
// Discovery runs in the background; until it finishes (or if a CLI fails) the static list is used.

const discoverTTL = 10 * time.Minute

var disc struct {
	sync.Mutex
	models     map[string][]Model
	efforts    map[string][]string
	at         map[string]time.Time
	refreshing map[string]bool
}

// Catalog lists every provider Relay knows about, with CLI-discovered models where available.
// Prices are illustrative and only used for simulated cost.
func Catalog() []Provider {
	out := staticCatalog()
	for i := range out {
		p := &out[i]
		if p.Binary == "" || !p.Installed() {
			continue
		}
		disc.Lock()
		models, efforts, at := disc.models[p.ID], disc.efforts[p.ID], disc.at[p.ID]
		stale := time.Since(at) > discoverTTL
		disc.Unlock()
		if stale {
			go refresh(p.ID)
		}
		if len(models) > 0 {
			p.Models = mergePrices(p.Models, models)
		}
		if len(efforts) > 0 {
			p.Efforts = efforts
		}
	}
	return out
}

// WarmCatalog starts model discovery for all installed CLIs without blocking.
func WarmCatalog() {
	for _, p := range staticCatalog() {
		if p.Binary != "" {
			go refresh(p.ID)
		}
	}
}

// mergePrices keeps illustrative prices of known static models and appends discovered ones.
func mergePrices(static, found []Model) []Model {
	price := map[string]Model{}
	for _, m := range static {
		price[m.ID] = m
	}
	out := make([]Model, 0, len(found)+1)
	for _, m := range found {
		if s, ok := price[m.ID]; ok {
			m.InputPerM, m.OutputPerM = s.InputPerM, s.OutputPerM
		}
		out = append(out, m)
	}
	return out
}

func refresh(id string) {
	disc.Lock()
	if disc.refreshing == nil {
		disc.refreshing, disc.models, disc.efforts, disc.at = map[string]bool{}, map[string][]Model{}, map[string][]string{}, map[string]time.Time{}
	}
	if disc.refreshing[id] {
		disc.Unlock()
		return
	}
	disc.refreshing[id] = true
	disc.Unlock()

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	var models []Model
	switch id {
	case "opencode":
		models = discoverOpenCode(ctx)
	case "codex":
		models = discoverCodex(ctx)
	}
	disc.Lock()
	defer disc.Unlock()
	disc.refreshing[id] = false
	disc.at[id] = time.Now() // also on failure, so a broken CLI is not retried on every request
	if len(models) == 0 {
		return
	}
	disc.models[id] = models
	set := map[string]bool{}
	for _, m := range models {
		for _, e := range m.Efforts {
			set[e] = true
		}
	}
	if len(set) > 0 {
		var all []string
		for _, e := range effortOrder {
			if set[e] {
				all = append(all, e)
			}
		}
		disc.efforts[id] = all
	}
}

var effortOrder = []string{"minimal", "low", "medium", "high", "xhigh", "max", "ultra"}

func discoverOpenCode(ctx context.Context) []Model {
	out, err := exec.CommandContext(ctx, "opencode", "models").Output()
	if err != nil {
		return nil
	}
	models := []Model{{ID: "default", Name: "Your OpenCode default", Description: "Whatever model OpenCode is configured to use"}}
	var ids []string
	for _, l := range strings.Split(string(out), "\n") {
		if l = strings.TrimSpace(l); strings.Contains(l, "/") && !strings.ContainsAny(l, " \t") {
			ids = append(ids, l)
		}
	}
	sort.Strings(ids)
	for _, id := range ids {
		prov, name, _ := strings.Cut(id, "/")
		models = append(models, Model{ID: id, Name: name + " (" + prov + ")"})
	}
	return models
}

func discoverCodex(ctx context.Context) []Model {
	out, err := exec.CommandContext(ctx, "codex", "debug", "models").Output()
	if err != nil {
		return nil
	}
	var doc struct {
		Models []struct {
			Slug        string `json:"slug"`
			DisplayName string `json:"display_name"`
			Description string `json:"description"`
			Visibility  string `json:"visibility"`
			Levels      []struct {
				Effort string `json:"effort"`
			} `json:"supported_reasoning_levels"`
		} `json:"models"`
	}
	if json.Unmarshal(out, &doc) != nil {
		return nil
	}
	var models []Model
	for _, m := range doc.Models {
		if m.Visibility != "" && m.Visibility != "list" {
			continue
		}
		mm := Model{ID: m.Slug, Name: firstNonEmpty(m.DisplayName, m.Slug), Description: m.Description}
		for _, l := range m.Levels {
			mm.Efforts = append(mm.Efforts, l.Effort)
		}
		models = append(models, mm)
	}
	return models
}

// ResetDiscovery forgets discovered models so the next Catalog call rediscovers them (used by tests that swap CLIs on PATH).
func ResetDiscovery() {
	disc.Lock()
	defer disc.Unlock()
	disc.refreshing, disc.models, disc.efforts, disc.at = map[string]bool{}, map[string][]Model{}, map[string][]string{}, map[string]time.Time{}
}
