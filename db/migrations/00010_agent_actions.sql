-- +goose Up
-- Audit log of what AI employees did (or were refused) inside Relay itself.
CREATE TABLE agent_actions (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  employee_id     TEXT NOT NULL DEFAULT '',
  execution_id    TEXT NOT NULL DEFAULT '',
  conversation_id TEXT NOT NULL DEFAULT '',
  action          TEXT NOT NULL,
  args            JSONTEXT NOT NULL DEFAULT '{}',
  status          TEXT NOT NULL CHECK (status IN ('done','blocked','failed')),
  message         TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX agent_actions_ws_idx ON agent_actions(workspace_id, id DESC);

-- +goose Down
DROP TABLE agent_actions;
