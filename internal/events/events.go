// Package events persists durable domain events and fans them out to live subscribers.
//
// Durable events are written in the same SQLite transaction as the change they describe and
// broadcast only after commit. Ephemeral events (stream deltas, progress ticks) are never stored.
package events

import (
	"context"
	"encoding/json"
	"log/slog"
	"sync"
	"sync/atomic"

	"github.com/psylog/relay/internal/db"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// Event types.
const (
	MessageCreated    = "message.created"
	MessageDelta      = "message.delta" // ephemeral
	MessageCompleted  = "message.completed"
	MessageUpdated    = "message.updated"
	ExecutionStarted  = "execution.started"
	ExecutionProgress = "execution.progress" // ephemeral
	ExecutionBlocked  = "execution.blocked"
	ExecutionResumed  = "execution.resumed"
	ExecutionDone     = "execution.completed"
	ExecutionFailed   = "execution.failed"
	ExecutionCanceled = "execution.cancelled"
	EmployeeStatus    = "employee.status_changed"
	TaskCreated       = "task.created"
	TaskUpdated       = "task.updated"
	TaskDeleted       = "task.deleted"
	HandoffRequested  = "handoff.requested"
	HandoffAccepted   = "handoff.accepted"
	HandoffCompleted  = "handoff.completed"
	BlockerOpened     = "blocker.opened"
	BlockerResolved   = "blocker.resolved"
	ContextDecision   = "context.decision_published"
	ContextChanged    = "context.changed"
	ConversationNew   = "conversation.created"
	ConversationUpd   = "conversation.updated"
)

// Event is the wire and storage shape of a domain event.
type Event struct {
	Seq            int64      `json:"seq"`
	ID             string     `json:"id"`
	WorkspaceID    string     `json:"workspaceId"`
	Type           string     `json:"type"`
	ProjectID      string     `json:"projectId,omitempty"`
	ConversationID string     `json:"conversationId,omitempty"`
	EmployeeID     string     `json:"employeeId,omitempty"`
	TaskID         string     `json:"taskId,omitempty"`
	ExecutionID    string     `json:"executionId,omitempty"`
	ActorType      string     `json:"actorType,omitempty"`
	ActorID        string     `json:"actorId,omitempty"`
	Summary        string     `json:"summary,omitempty"`
	IsActivity     bool       `json:"isActivity"`
	Payload        jsonx.JSON `json:"payload"`
	CreatedAt      string     `json:"createdAt"`
	// Ephemeral events have Seq 0, are delivered live only and are never replayed.
	Ephemeral bool `json:"ephemeral,omitempty"`
}

// New describes an event to record. Zero values are fine for unused references.
type New struct {
	WorkspaceID    string
	Type           string
	ProjectID      string
	ConversationID string
	EmployeeID     string
	TaskID         string
	ExecutionID    string
	ActorType      string
	ActorID        string
	Summary        string
	Activity       bool
	Payload        any
}

// FromRow converts a stored event.
func FromRow(e store.Event) Event {
	return Event{Seq: e.Seq, ID: e.ID, WorkspaceID: e.WorkspaceID, Type: e.Type, ProjectID: e.ProjectID, ConversationID: e.ConversationID,
		EmployeeID: e.EmployeeID, TaskID: e.TaskID, ExecutionID: e.ExecutionID, ActorType: e.ActorType, ActorID: e.ActorID,
		Summary: e.Summary, IsActivity: e.IsActivity, Payload: e.Payload, CreatedAt: e.CreatedAt}
}

func payload(v any) jsonx.JSON {
	if v == nil {
		return jsonx.JSON("{}")
	}
	if raw, ok := v.(json.RawMessage); ok {
		return jsonx.JSON(raw)
	}
	return jsonx.Of(v)
}

// Bus records and publishes events.
type Bus struct {
	db  *db.DB
	Hub *Hub
	log *slog.Logger
	mu  sync.Mutex // serialises write transactions with publishing so live order equals seq order
}

// NewBus builds a Bus over db.
func NewBus(d *db.DB, log *slog.Logger) *Bus {
	return &Bus{db: d, Hub: NewHub(log), log: log}
}

// Tx is a write transaction that can record events.
type Tx struct {
	Q       *store.Queries
	ctx     context.Context
	pending []Event
}

// Emit records an event as part of the transaction; it is broadcast after commit.
func (t *Tx) Emit(n New) (Event, error) {
	row, err := t.Q.InsertEvent(t.ctx, store.InsertEventParams{
		ID: ids.New(ids.Event), WorkspaceID: n.WorkspaceID, Type: n.Type, ProjectID: n.ProjectID, ConversationID: n.ConversationID,
		EmployeeID: n.EmployeeID, TaskID: n.TaskID, ExecutionID: n.ExecutionID, ActorType: n.ActorType, ActorID: n.ActorID,
		Summary: n.Summary, IsActivity: n.Activity, Payload: payload(n.Payload), CreatedAt: ids.Now(),
	})
	if err != nil {
		return Event{}, err
	}
	ev := FromRow(row)
	t.pending = append(t.pending, ev)
	return ev, nil
}

// Tx runs fn in a write transaction, persisting emitted events atomically with the data changes,
// then publishing them in sequence order after commit.
func (b *Bus) Tx(ctx context.Context, fn func(tx *Tx) error) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	var tx *Tx
	err := b.db.Tx(ctx, func(q *store.Queries) error {
		tx = &Tx{Q: q, ctx: ctx}
		return fn(tx)
	})
	if err != nil {
		return err
	}
	for _, ev := range tx.pending {
		b.Hub.Publish(ev)
	}
	return nil
}

// Emit records a single standalone event.
func (b *Bus) Emit(ctx context.Context, n New) (Event, error) {
	var ev Event
	err := b.Tx(ctx, func(tx *Tx) error {
		var err error
		ev, err = tx.Emit(n)
		return err
	})
	return ev, err
}

// Ephemeral broadcasts a live-only event.
func (b *Bus) Ephemeral(n New) {
	b.Hub.Publish(Event{ID: ids.New(ids.Event), WorkspaceID: n.WorkspaceID, Type: n.Type, ProjectID: n.ProjectID,
		ConversationID: n.ConversationID, EmployeeID: n.EmployeeID, TaskID: n.TaskID, ExecutionID: n.ExecutionID,
		Payload: payload(n.Payload), CreatedAt: ids.Now(), Ephemeral: true})
}

// Hub fans events out to subscribers without ever blocking a publisher.
type Hub struct {
	mu   sync.RWMutex
	subs map[*Subscriber]struct{}
	log  *slog.Logger
	ever atomic.Int64
}

// NewHub creates an empty hub.
func NewHub(log *slog.Logger) *Hub { return &Hub{subs: map[*Subscriber]struct{}{}, log: log} }

// Subscriber is one live connection.
type Subscriber struct {
	WorkspaceID string
	C           chan Event
	// Lagged is closed when the subscriber fell behind and was dropped; it must reconnect and catch up.
	Lagged chan struct{}
	mu     sync.RWMutex
	convs  map[string]struct{}
	once   sync.Once
}

// Watch marks a conversation as watched, so its ephemeral events (stream deltas) are delivered.
func (s *Subscriber) Watch(conversationID string, on bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if on {
		s.convs[conversationID] = struct{}{}
	} else {
		delete(s.convs, conversationID)
	}
}

func (s *Subscriber) watching(id string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	_, ok := s.convs[id]
	return ok
}

// Subscribe registers a subscriber for a workspace.
func (h *Hub) Subscribe(workspaceID string) *Subscriber {
	s := &Subscriber{WorkspaceID: workspaceID, C: make(chan Event, 512), Lagged: make(chan struct{}), convs: map[string]struct{}{}}
	h.mu.Lock()
	h.subs[s] = struct{}{}
	h.mu.Unlock()
	h.ever.Add(1)
	return s
}

// Unsubscribe removes s.
func (h *Hub) Unsubscribe(s *Subscriber) {
	h.mu.Lock()
	delete(h.subs, s)
	h.mu.Unlock()
}

// Count is the number of connected subscribers.
func (h *Hub) Count() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.subs)
}

// Publish delivers ev to matching subscribers.
func (h *Hub) Publish(ev Event) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for s := range h.subs {
		if s.WorkspaceID != ev.WorkspaceID {
			continue
		}
		if ev.Ephemeral && ev.ConversationID != "" && !s.watching(ev.ConversationID) {
			continue
		}
		select {
		case s.C <- ev:
		default:
			s.once.Do(func() { close(s.Lagged) })
			h.log.Warn("subscriber lagged; dropping", "workspace", s.WorkspaceID)
		}
	}
}
