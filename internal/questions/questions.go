// Package questions owns portable, versioned KubeLab question-package validation.
package questions

import (
	"bytes"
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"regexp"
	"sort"
	"strings"
)

const CurrentSchemaVersion = "1.0.0"

var (
	semver    = regexp.MustCompile(`^[0-9]+\.[0-9]+\.[0-9]+$`)
	packageID = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,99}$`)
)

// Schema is the formal JSON Schema distributed to question authors.
//
//go:embed question.schema.json
var Schema []byte

// Package is the stable common subset all question types share. Type-specific fields remain
// in the raw package so future registries can evolve without breaking existing content.
type Package struct {
	SchemaVersion    string          `json:"schemaVersion"`
	ID               string          `json:"id"`
	Version          string          `json:"version"`
	Title            string          `json:"title"`
	Type             string          `json:"type"`
	Difficulty       string          `json:"difficulty"`
	Description      string          `json:"description"`
	Tags             []string        `json:"tags,omitempty"`
	Collections      []string        `json:"collections,omitempty"`
	EstimatedMinutes int64           `json:"estimatedMinutes,omitempty"`
	Points           int64           `json:"points,omitempty"`
	Raw              json.RawMessage `json:"-"`
}

// ParseJSON parses a portable package, rejects malformed common fields and produces canonical
// JSON for persistence and duplicate detection. Execution fields are deliberately not run here.
func ParseJSON(input []byte) (Package, error) {
	if len(input) == 0 {
		return Package{}, fmt.Errorf("a question package is required")
	}
	if len(input) > 1<<20 {
		return Package{}, fmt.Errorf("question package exceeds the 1 MiB import limit")
	}
	dec := json.NewDecoder(bytes.NewReader(input))
	var p Package
	if err := dec.Decode(&p); err != nil {
		return Package{}, fmt.Errorf("invalid JSON: %w", err)
	}
	p.Raw = append(json.RawMessage(nil), input...)
	if dec.More() {
		return Package{}, fmt.Errorf("question package must contain one JSON object")
	}
	if err := validate(p); err != nil {
		return Package{}, err
	}
	var canonical any
	if err := json.Unmarshal(input, &canonical); err != nil {
		return Package{}, fmt.Errorf("invalid JSON: %w", err)
	}
	b, err := json.Marshal(canonical)
	if err != nil {
		return Package{}, fmt.Errorf("canonicalize package: %w", err)
	}
	p.Raw = b
	return p, nil
}

func validate(p Package) error {
	if p.SchemaVersion != CurrentSchemaVersion {
		return fmt.Errorf("schemaVersion must be %s", CurrentSchemaVersion)
	}
	if !packageID.MatchString(p.ID) {
		return fmt.Errorf("id must be lowercase kebab-case and 2–100 characters")
	}
	if !semver.MatchString(p.Version) {
		return fmt.Errorf("version must use semantic versioning (for example 1.0.0)")
	}
	if n := len(strings.TrimSpace(p.Title)); n < 3 || n > 200 {
		return fmt.Errorf("title must be 3–200 characters")
	}
	if n := len(strings.TrimSpace(p.Type)); n < 2 || n > 64 {
		return fmt.Errorf("type must be 2–64 characters")
	}
	if n := len(strings.TrimSpace(p.Difficulty)); n == 0 || n > 64 {
		return fmt.Errorf("difficulty must be 1–64 characters")
	}
	if n := len(strings.TrimSpace(p.Description)); n == 0 || n > 20000 {
		return fmt.Errorf("description must be 1–20,000 characters")
	}
	if p.EstimatedMinutes < 0 || p.EstimatedMinutes > 1440 {
		return fmt.Errorf("estimatedMinutes must be between 0 and 1440")
	}
	if p.Points < 0 || p.Points > 100000 {
		return fmt.Errorf("points must be between 0 and 100000")
	}
	if err := uniqueStrings("tags", p.Tags, 64); err != nil {
		return err
	}
	if err := uniqueStrings("collections", p.Collections, 100); err != nil {
		return err
	}
	var setup struct {
		Setup struct {
			Manifests []struct {
				Content string `json:"content"`
			} `json:"manifests"`
		} `json:"setup"`
	}
	if err := json.Unmarshal(p.Raw, &setup); err != nil {
		return fmt.Errorf("invalid setup configuration: %w", err)
	}
	if len(setup.Setup.Manifests) > 32 {
		return fmt.Errorf("setup.manifests may contain at most 32 items")
	}
	total := 0
	for i, manifest := range setup.Setup.Manifests {
		if strings.TrimSpace(manifest.Content) == "" || len(manifest.Content) > 1<<18 {
			return fmt.Errorf("setup.manifests[%d].content must be 1–262144 characters", i)
		}
		total += len(manifest.Content)
	}
	if total > 1<<20 {
		return fmt.Errorf("setup manifests exceed the 1 MiB import limit")
	}
	return nil
}

func uniqueStrings(field string, values []string, maxLength int) error {
	if len(values) > 50 {
		return fmt.Errorf("%s may contain at most 50 items", field)
	}
	seen := make(map[string]struct{}, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" || len(value) > maxLength {
			return fmt.Errorf("each %s item must be 1–%d characters", field, maxLength)
		}
		if _, ok := seen[value]; ok {
			return fmt.Errorf("%s must not contain duplicates", field)
		}
		seen[value] = struct{}{}
	}
	return nil
}

// Hash identifies the canonical package bytes, not its transport formatting.
func (p Package) Hash() string {
	sum := sha256.Sum256(p.Raw)
	return hex.EncodeToString(sum[:])
}

// SortedStrings returns a copy suitable for deterministic storage and display.
func SortedStrings(values []string) []string {
	out := append([]string(nil), values...)
	sort.Strings(out)
	return out
}
