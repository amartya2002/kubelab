// Package ctxengine is the foundation for the future context engine: domain types, replaceable
// interfaces, and a basic deterministic SQLite implementation. There is no summarisation,
// embedding or LLM retrieval here by design.
package ctxengine

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// Kind classifies a context record.
type Kind string

// Record kinds.
const (
	KindNote     Kind = "note"
	KindDecision Kind = "decision"
	KindFinding  Kind = "finding"
)

// Evidence points at the source backing a record.
type Evidence struct {
	ID      string `json:"id"`
	Kind    string `json:"kind"` // message|task|execution|file|url
	Ref     string `json:"ref"`
	Excerpt string `json:"excerpt"`
}

// Record is a unit of shared project context (a note, decision or finding).
type Record struct {
	ID          string     `json:"id"`
	WorkspaceID string     `json:"workspaceId"`
	ProjectID   string     `json:"projectId"`
	Kind        Kind       `json:"kind"`
	Title       string     `json:"title"`
	Body        string     `json:"body"`
	Severity    string     `json:"severity"`
	Status      string     `json:"status"`
	Revision    int        `json:"revision"`
	AuthorType  string     `json:"authorType"`
	AuthorID    string     `json:"authorId"`
	Evidence    []Evidence `json:"evidence"`
	CreatedAt   string     `json:"createdAt"`
	UpdatedAt   string     `json:"updatedAt"`
}

// Revision is one historical version of a record.
type Revision struct {
	ID        string `json:"id"`
	RecordID  string `json:"recordId"`
	Revision  int    `json:"revision"`
	Title     string `json:"title"`
	Body      string `json:"body"`
	Status    string `json:"status"`
	AuthorID  string `json:"authorId"`
	CreatedAt string `json:"createdAt"`
}

// Checkpoint freezes the active records of a project at a point in time.
type Checkpoint struct {
	ID             string          `json:"id"`
	ProjectID      string          `json:"projectId"`
	ConversationID string          `json:"conversationId"`
	Label          string          `json:"label"`
	Entries        []SnapshotEntry `json:"entries"`
	CreatedAt      string          `json:"createdAt"`
}

// SnapshotEntry pins one record at one revision.
type SnapshotEntry struct {
	RecordID string `json:"recordId"`
	Revision int    `json:"revision"`
	Title    string `json:"title"`
}

// NewRecord is the input for creating a record.
type NewRecord struct {
	WorkspaceID, ProjectID string
	Kind                   Kind
	Title, Body, Severity  string
	AuthorType, AuthorID   string
	Evidence               []Evidence
}

// Patch updates a record; nil fields are unchanged.
type Patch struct {
	Title, Body, Severity, Status *string
	AuthorID                      string
}

// Filter selects records.
type Filter struct {
	WorkspaceID, ProjectID string
	Kind                   Kind
	Status                 string
	Limit                  int
}

// Repository stores context records. Swap the implementation to change where context lives.
type Repository interface {
	Create(ctx context.Context, in NewRecord) (Record, error)
	Get(ctx context.Context, workspaceID, id string) (Record, error)
	Update(ctx context.Context, workspaceID, id string, p Patch) (Record, error)
	List(ctx context.Context, f Filter) ([]Record, error)
	Revisions(ctx context.Context, workspaceID, id string) ([]Revision, error)
	Checkpoint(ctx context.Context, workspaceID, projectID, conversationID, label, by string) (Checkpoint, error)
	Checkpoints(ctx context.Context, workspaceID, projectID string) ([]Checkpoint, error)
}

// CompileRequest asks for the context an execution should see.
type CompileRequest struct {
	WorkspaceID, ProjectID string
	MaxRecords             int
}

// Compiled is the context handed to an executor.
type Compiled struct {
	ProjectID string   `json:"projectId"`
	Records   []Record `json:"records"`
	Text      string   `json:"text"`
	// Fingerprint changes whenever any included record or revision changes.
	Fingerprint string `json:"fingerprint"`
}

// Compiler turns stored context into what an executor sees. The real engine will replace this.
type Compiler interface {
	Compile(ctx context.Context, req CompileRequest) (Compiled, error)
}

// SQLite implements Repository and Compiler over sqlc queries (which may be bound to a transaction).
type SQLite struct{ Q *store.Queries }

// New binds the repository to queries.
func New(q *store.Queries) *SQLite { return &SQLite{Q: q} }

func toRecord(r store.ContextRecord, ev []store.EvidenceRef) Record {
	rec := Record{ID: r.ID, WorkspaceID: r.WorkspaceID, ProjectID: r.ProjectID, Kind: Kind(r.Kind), Title: r.Title, Body: r.Body,
		Severity: r.Severity, Status: r.Status, Revision: int(r.CurrentRevision), AuthorType: r.AuthorType, AuthorID: r.AuthorID,
		CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, Evidence: []Evidence{}}
	for _, e := range ev {
		rec.Evidence = append(rec.Evidence, Evidence{ID: e.ID, Kind: e.Kind, Ref: e.Ref, Excerpt: e.Excerpt})
	}
	return rec
}

// Create implements Repository.
func (s *SQLite) Create(ctx context.Context, in NewRecord) (Record, error) {
	if in.AuthorType == "" {
		in.AuthorType = "user"
	}
	row, err := s.Q.CreateContextRecord(ctx, store.CreateContextRecordParams{ID: ids.New(ids.Context), WorkspaceID: in.WorkspaceID,
		ProjectID: in.ProjectID, Kind: string(in.Kind), Title: in.Title, Body: in.Body, Severity: in.Severity, AuthorType: in.AuthorType, AuthorID: in.AuthorID})
	if err != nil {
		return Record{}, err
	}
	if _, err := s.Q.CreateContextRevision(ctx, store.CreateContextRevisionParams{ID: ids.New(ids.Revision), RecordID: row.ID, Revision: 1,
		Title: row.Title, Body: row.Body, Status: row.Status, AuthorType: in.AuthorType, AuthorID: in.AuthorID}); err != nil {
		return Record{}, err
	}
	var evidence []store.EvidenceRef
	for _, e := range in.Evidence {
		ref, err := s.Q.CreateEvidenceRef(ctx, store.CreateEvidenceRefParams{ID: ids.New(ids.Evidence), RecordID: row.ID, Kind: e.Kind, Ref: e.Ref, Excerpt: e.Excerpt})
		if err != nil {
			return Record{}, err
		}
		evidence = append(evidence, ref)
	}
	return toRecord(row, evidence), nil
}

// Get implements Repository.
func (s *SQLite) Get(ctx context.Context, workspaceID, id string) (Record, error) {
	row, err := s.Q.GetContextRecord(ctx, store.GetContextRecordParams{WorkspaceID: workspaceID, ID: id})
	if err != nil {
		return Record{}, err
	}
	ev, err := s.Q.ListEvidenceRefs(ctx, id)
	if err != nil {
		return Record{}, err
	}
	return toRecord(row, ev), nil
}

// Update implements Repository, appending a revision.
func (s *SQLite) Update(ctx context.Context, workspaceID, id string, p Patch) (Record, error) {
	row, err := s.Q.GetContextRecord(ctx, store.GetContextRecordParams{WorkspaceID: workspaceID, ID: id})
	if err != nil {
		return Record{}, err
	}
	if p.Title != nil {
		row.Title = *p.Title
	}
	if p.Body != nil {
		row.Body = *p.Body
	}
	if p.Severity != nil {
		row.Severity = *p.Severity
	}
	if p.Status != nil {
		row.Status = *p.Status
	}
	rev := row.CurrentRevision + 1
	updated, err := s.Q.UpdateContextRecord(ctx, store.UpdateContextRecordParams{Title: row.Title, Body: row.Body, Severity: row.Severity,
		Status: row.Status, CurrentRevision: rev, WorkspaceID: workspaceID, ID: id})
	if err != nil {
		return Record{}, err
	}
	if _, err := s.Q.CreateContextRevision(ctx, store.CreateContextRevisionParams{ID: ids.New(ids.Revision), RecordID: id, Revision: rev,
		Title: updated.Title, Body: updated.Body, Status: updated.Status, AuthorType: "user", AuthorID: p.AuthorID}); err != nil {
		return Record{}, err
	}
	ev, _ := s.Q.ListEvidenceRefs(ctx, id)
	return toRecord(updated, ev), nil
}

// List implements Repository.
func (s *SQLite) List(ctx context.Context, f Filter) ([]Record, error) {
	if f.Limit <= 0 {
		f.Limit = 100
	}
	rows, err := s.Q.ListContextRecords(ctx, store.ListContextRecordsParams{WorkspaceID: f.WorkspaceID, ProjectID: f.ProjectID,
		Kind: string(f.Kind), Status: f.Status, Lim: int64(f.Limit)})
	if err != nil {
		return nil, err
	}
	out := make([]Record, 0, len(rows))
	for _, r := range rows {
		ev, err := s.Q.ListEvidenceRefs(ctx, r.ID)
		if err != nil {
			return nil, err
		}
		out = append(out, toRecord(r, ev))
	}
	return out, nil
}

// Revisions implements Repository.
func (s *SQLite) Revisions(ctx context.Context, workspaceID, id string) ([]Revision, error) {
	if _, err := s.Q.GetContextRecord(ctx, store.GetContextRecordParams{WorkspaceID: workspaceID, ID: id}); err != nil {
		return nil, err
	}
	rows, err := s.Q.ListContextRevisions(ctx, id)
	if err != nil {
		return nil, err
	}
	out := make([]Revision, 0, len(rows))
	for _, r := range rows {
		out = append(out, Revision{ID: r.ID, RecordID: r.RecordID, Revision: int(r.Revision), Title: r.Title, Body: r.Body, Status: r.Status, AuthorID: r.AuthorID, CreatedAt: r.CreatedAt})
	}
	return out, nil
}

func toCheckpoint(c store.Checkpoint) Checkpoint {
	cp := Checkpoint{ID: c.ID, ProjectID: c.ProjectID, ConversationID: c.ConversationID, Label: c.Label, CreatedAt: c.CreatedAt, Entries: []SnapshotEntry{}}
	_ = c.Snapshot.Decode(&cp.Entries)
	return cp
}

// Checkpoint implements Repository.
func (s *SQLite) Checkpoint(ctx context.Context, workspaceID, projectID, conversationID, label, by string) (Checkpoint, error) {
	recs, err := s.List(ctx, Filter{WorkspaceID: workspaceID, ProjectID: projectID, Status: "active", Limit: 500})
	if err != nil {
		return Checkpoint{}, err
	}
	entries := make([]SnapshotEntry, 0, len(recs))
	for _, r := range recs {
		entries = append(entries, SnapshotEntry{RecordID: r.ID, Revision: r.Revision, Title: r.Title})
	}
	row, err := s.Q.CreateCheckpoint(ctx, store.CreateCheckpointParams{ID: ids.New(ids.Checkpoint), WorkspaceID: workspaceID, ProjectID: projectID,
		ConversationID: conversationID, Label: label, Snapshot: jsonx.Of(entries), CreatedBy: by})
	if err != nil {
		return Checkpoint{}, err
	}
	return toCheckpoint(row), nil
}

// Checkpoints implements Repository.
func (s *SQLite) Checkpoints(ctx context.Context, workspaceID, projectID string) ([]Checkpoint, error) {
	rows, err := s.Q.ListCheckpoints(ctx, store.ListCheckpointsParams{WorkspaceID: workspaceID, ProjectID: projectID})
	if err != nil {
		return nil, err
	}
	out := make([]Checkpoint, 0, len(rows))
	for _, r := range rows {
		out = append(out, toCheckpoint(r))
	}
	return out, nil
}

// Compile implements Compiler deterministically: active decisions first, then findings and notes, newest first.
func (s *SQLite) Compile(ctx context.Context, req CompileRequest) (Compiled, error) {
	max := req.MaxRecords
	if max <= 0 {
		max = 20
	}
	recs, err := s.List(ctx, Filter{WorkspaceID: req.WorkspaceID, ProjectID: req.ProjectID, Status: "active", Limit: 200})
	if err != nil {
		return Compiled{}, err
	}
	rank := map[Kind]int{KindDecision: 0, KindFinding: 1, KindNote: 2}
	sort.SliceStable(recs, func(i, j int) bool { return rank[recs[i].Kind] < rank[recs[j].Kind] })
	if len(recs) > max {
		recs = recs[:max]
	}
	var b strings.Builder
	var fp strings.Builder
	for _, r := range recs {
		fmt.Fprintf(&b, "[%s] %s: %s\n", r.Kind, r.Title, r.Body)
		fmt.Fprintf(&fp, "%s@%d;", r.ID, r.Revision)
	}
	return Compiled{ProjectID: req.ProjectID, Records: recs, Text: b.String(), Fingerprint: fp.String()}, nil
}

var (
	_ Repository = (*SQLite)(nil)
	_ Compiler   = (*SQLite)(nil)
)
