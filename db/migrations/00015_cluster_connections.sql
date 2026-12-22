-- +goose Up
CREATE TABLE cluster_connections (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  safety_class TEXT NOT NULL CHECK (safety_class IN ('disposable','development','restricted','read_only','production')),
  context_name TEXT NOT NULL DEFAULT '',
  endpoint TEXT NOT NULL DEFAULT '',
  encrypted_kubeconfig BLOB,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX cluster_connections_workspace_idx ON cluster_connections(workspace_id, updated_at DESC);
-- +goose Down
DROP TABLE cluster_connections;
