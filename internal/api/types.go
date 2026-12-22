package api

import (
	"context"
	"strconv"

	"github.com/psylog/relay/internal/events"
)

type (
	contextT = context.Context
	eventsTx = events.Tx
)

func itoa(i int) string { return strconv.Itoa(i) }

// emitActivity records an activity-feed event for a generic CRUD change.
func emitActivity(tx *eventsTx, workspaceID, typ, projectID, summary string, payload any) error {
	_, err := tx.Emit(events.New{WorkspaceID: workspaceID, Type: typ, ProjectID: projectID, Activity: true, Summary: summary, Payload: payload})
	return err
}
