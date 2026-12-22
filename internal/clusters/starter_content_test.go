package clusters

import (
	"encoding/json"
	"testing"

	"github.com/psylog/relay/internal/questions"
)

func TestStarterQuestionManifestsPassLabSafetyPreparation(t *testing.T) {
	packages, err := questions.StarterPackages()
	if err != nil {
		t.Fatal(err)
	}
	checked := 0
	for _, pkg := range packages {
		var body struct {
			Setup struct {
				Manifests []struct {
					Content string `json:"content"`
				} `json:"manifests"`
			} `json:"setup"`
		}
		if err := json.Unmarshal(pkg.Raw, &body); err != nil {
			t.Fatalf("decode %s: %v", pkg.ID, err)
		}
		if len(body.Setup.Manifests) == 0 {
			continue
		}
		manifests := make([]string, 0, len(body.Setup.Manifests))
		for _, item := range body.Setup.Manifests {
			manifests = append(manifests, item.Content)
		}
		if _, err := prepareLabManifests("kl-starter", "lab_starter", manifests); err != nil {
			t.Errorf("starter package %s has manifests rejected by lab safety checks: %v", pkg.ID, err)
		}
		checked++
	}
	// Floor, not an exact count: new manifest-backed packages must pass the same checks, but adding one is not a failure.
	if checked < 107 {
		t.Fatalf("validated manifests for %d packages, want at least 107", checked)
	}
}
