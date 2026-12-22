package questions

import (
	"encoding/json"
	"io/fs"
	"strings"
	"testing"
)

// Every enriched starter question must teach, not only pose a problem: a stepped walkthrough with
// commands and expected output, an interview answer, hints, common mistakes and a deepDive.
// The lab-* (live-verified, short) and qa-* (concept notes) families are exempt until they are
// deepened; see docs/PROGRESS.md.
func TestStarterQuestionsHaveDepth(t *testing.T) {
	files, err := fs.Glob(starterFiles, "starter/*.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range files {
		data, err := starterFiles.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		var doc struct {
			ID          string   `json:"id"`
			DeepDive    []string `json:"deepDive"`
			Walkthrough []struct {
				Title    string   `json:"title"`
				Commands []string `json:"commands"`
				Expect   string   `json:"expect"`
			} `json:"walkthrough"`
			InterviewAnswer string   `json:"interviewAnswer"`
			Hints           []string `json:"hints"`
			CommonMistakes  []string `json:"commonMistakes"`
		}
		if err := json.Unmarshal(data, &doc); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if strings.HasPrefix(doc.ID, "lab-") || strings.HasPrefix(doc.ID, "qa-") {
			continue
		}
		if len(doc.Walkthrough) < 4 {
			t.Errorf("%s: walkthrough has %d steps, want >= 4", doc.ID, len(doc.Walkthrough))
		}
		for i, s := range doc.Walkthrough {
			if s.Title == "" || len(s.Commands) == 0 || s.Expect == "" {
				t.Errorf("%s: walkthrough step %d needs title, commands and expect", doc.ID, i+1)
			}
		}
		if len(doc.Hints) < 3 || len(doc.CommonMistakes) < 3 {
			t.Errorf("%s: needs >= 3 hints and >= 3 commonMistakes", doc.ID)
		}
		if strings.TrimSpace(doc.InterviewAnswer) == "" {
			t.Errorf("%s: missing interviewAnswer", doc.ID)
		}
		if len(doc.DeepDive) < 3 {
			t.Errorf("%s: deepDive has %d paragraphs, want >= 3", doc.ID, len(doc.DeepDive))
		}
	}
}
