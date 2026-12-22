-- +goose Up
CREATE TABLE lab_sessions (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 question_id TEXT NOT NULL REFERENCES questions(id), cluster_connection_id TEXT REFERENCES cluster_connections(id),
 namespace TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN ('CREATED','PROVISIONING','INITIALIZING','READY','RUNNING','VALIDATING','COMPLETED','FAILED','CANCELLING','CLEANING_UP','TERMINATED')),
 created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX lab_sessions_workspace_idx ON lab_sessions(workspace_id, updated_at DESC);
-- +goose Down
DROP TABLE lab_sessions;
