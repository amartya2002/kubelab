-- +goose Up
-- Repair databases where migration 00011 recorded success without creating boards.
CREATE TABLE IF NOT EXISTS boards (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  key          TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  color        TEXT NOT NULL DEFAULT '#6366f1',
  project_ids  TEXT NOT NULL DEFAULT '[]',
  label_names  TEXT NOT NULL DEFAULT '[]',
  created_by   TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS boards_ws_idx ON boards(workspace_id, created_at);

-- +goose Down
DROP INDEX IF EXISTS boards_ws_idx;
DROP TABLE IF EXISTS boards;
