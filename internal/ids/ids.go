// Package ids generates prefixed, time-sortable identifiers and canonical timestamps.
package ids

import (
	"crypto/rand"
	"sync"
	"time"

	"github.com/oklog/ulid/v2"
)

var (
	mu      sync.Mutex
	entropy = ulid.Monotonic(rand.Reader, 0)
)

// New returns an ID such as "prj_01HZX..." — lexicographic order follows creation order.
func New(prefix string) string {
	mu.Lock()
	defer mu.Unlock()
	return prefix + "_" + ulid.MustNew(ulid.Timestamp(time.Now()), entropy).String()
}

// TimeFormat is the fixed-width UTC format stored in SQLite (sorts lexically).
const TimeFormat = "2006-01-02T15:04:05.000Z"

// Now returns the current UTC time in TimeFormat.
func Now() string { return time.Now().UTC().Format(TimeFormat) }

// Format renders t in TimeFormat.
func Format(t time.Time) string { return t.UTC().Format(TimeFormat) }

// Parse reads a TimeFormat timestamp.
func Parse(s string) (time.Time, error) { return time.Parse(TimeFormat, s) }

// Prefixes for every entity kind.
const (
	User         = "usr"
	Session      = "ses"
	Workspace    = "wsp"
	Project      = "prj"
	Team         = "tem"
	Employee     = "emp"
	Task         = "tsk"
	Conversation = "cnv"
	Message      = "msg"
	Execution    = "exe"
	Blocker      = "blk"
	Handoff      = "hof"
	Event        = "evt"
	Context      = "ctx"
	Revision     = "rev"
	Evidence     = "evd"
	Checkpoint   = "chk"
	Stage        = "stg"
	Company      = "cmp"
	Contact      = "con"
	Opportunity  = "opp"
	Ops          = "ops"
	Usage        = "use"
	Artifact     = "art"
	ProviderSess = "pss"
	Agent        = "act"
)
