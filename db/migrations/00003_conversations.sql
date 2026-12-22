-- +goose Up
-- Conversations, messages, executions, blockers, handoffs and the durable event log.

CREATE TABLE conversations (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  provider        TEXT NOT NULL DEFAULT '',  -- empty = use each employee's own configuration
  model           TEXT NOT NULL DEFAULT '',
  effort          TEXT NOT NULL DEFAULT '' CHECK (effort IN ('','low','medium','high')),
  archived_at     TEXT,
  created_by      TEXT NOT NULL REFERENCES users(id),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_message_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX conversations_project_idx ON conversations(project_id, last_message_at);
CREATE INDEX conversations_ws_idx ON conversations(workspace_id, last_message_at);

CREATE TABLE conversation_participants (
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  employee_id     TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (conversation_id, employee_id)
);
CREATE INDEX conversation_participants_employee_idx ON conversation_participants(employee_id);

CREATE TABLE messages (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  author_type     TEXT NOT NULL CHECK (author_type IN ('user','employee','system')),
  author_id       TEXT NOT NULL DEFAULT '',
  kind            TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text','activity','handoff','context','blocker','error','system')),
  content         TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'complete' CHECK (status IN ('streaming','complete','failed')),
  execution_id    TEXT,
  metadata        JSONTEXT NOT NULL DEFAULT '{}',
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX messages_conversation_idx ON messages(conversation_id, id);

CREATE TABLE executions (
  id                   TEXT PRIMARY KEY,
  workspace_id         TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id           TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  conversation_id      TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  employee_id          TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  task_id              TEXT,
  parent_execution_id  TEXT,
  retry_of             TEXT,
  provider             TEXT NOT NULL,
  model                TEXT NOT NULL,
  effort               TEXT NOT NULL,
  scenario             TEXT NOT NULL DEFAULT '',
  prompt               TEXT NOT NULL DEFAULT '',
  attempt              INTEGER NOT NULL DEFAULT 1,
  status               TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','blocked','completed','failed','cancelled')),
  progress             INTEGER NOT NULL DEFAULT 0,
  progress_label       TEXT NOT NULL DEFAULT '',
  error                TEXT NOT NULL DEFAULT '',
  summary              TEXT NOT NULL DEFAULT '',
  input_tokens         INTEGER NOT NULL DEFAULT 0,
  output_tokens        INTEGER NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  started_at           TEXT,
  finished_at          TEXT
);
CREATE INDEX executions_conversation_idx ON executions(conversation_id, created_at);
CREATE INDEX executions_employee_idx ON executions(employee_id, created_at);
CREATE INDEX executions_ws_status_idx ON executions(workspace_id, status);

CREATE TABLE blockers (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  execution_id    TEXT NOT NULL REFERENCES executions(id) ON DELETE CASCADE,
  employee_id     TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  task_id         TEXT,
  message_id      TEXT,
  question        TEXT NOT NULL,
  options         JSONTEXT NOT NULL DEFAULT '[]',
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','cancelled')),
  answer          TEXT NOT NULL DEFAULT '',
  resolved_by     TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  resolved_at     TEXT
);
CREATE INDEX blockers_ws_status_idx ON blockers(workspace_id, status);

CREATE TABLE handoffs (
  id                    TEXT PRIMARY KEY,
  workspace_id          TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id            TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  conversation_id       TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  from_employee_id      TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  to_employee_id        TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  from_execution_id     TEXT NOT NULL,
  to_execution_id       TEXT,
  task_id               TEXT,
  title                 TEXT NOT NULL,
  request               TEXT NOT NULL DEFAULT '',
  status                TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','in_progress','completed','failed')),
  result                TEXT NOT NULL DEFAULT '',
  created_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  completed_at          TEXT
);
CREATE INDEX handoffs_conversation_idx ON handoffs(conversation_id, created_at);

-- Durable domain events. seq gives a global total order that clients use for catch-up.
CREATE TABLE events (
  seq             INTEGER PRIMARY KEY AUTOINCREMENT,
  id              TEXT NOT NULL UNIQUE,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  type            TEXT NOT NULL,
  project_id      TEXT NOT NULL DEFAULT '',
  conversation_id TEXT NOT NULL DEFAULT '',
  employee_id     TEXT NOT NULL DEFAULT '',
  task_id         TEXT NOT NULL DEFAULT '',
  execution_id    TEXT NOT NULL DEFAULT '',
  actor_type      TEXT NOT NULL DEFAULT '',
  actor_id        TEXT NOT NULL DEFAULT '',
  summary         TEXT NOT NULL DEFAULT '',
  is_activity     BOOLEAN NOT NULL DEFAULT 0,
  payload         JSONTEXT NOT NULL DEFAULT '{}',
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX events_ws_idx ON events(workspace_id, seq);
CREATE INDEX events_project_idx ON events(project_id, seq);
CREATE INDEX events_employee_idx ON events(employee_id, seq);

-- +goose Down
DROP TABLE events;
DROP TABLE handoffs;
DROP TABLE blockers;
DROP TABLE executions;
DROP TABLE messages;
DROP TABLE conversation_participants;
DROP TABLE conversations;
