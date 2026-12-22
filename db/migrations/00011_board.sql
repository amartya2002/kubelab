-- +goose Up
-- Project board: richer task fields, labels, checklists, comments and saved views.
ALTER TABLE tasks ADD COLUMN start_date TEXT NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN estimate_minutes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tasks ADD COLUMN parent_id TEXT REFERENCES tasks(id) ON DELETE CASCADE;
ALTER TABLE tasks ADD COLUMN recurrence TEXT NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN position REAL NOT NULL DEFAULT 0;
CREATE INDEX tasks_parent_idx ON tasks(parent_id);

CREATE TABLE task_labels (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  color        TEXT NOT NULL DEFAULT '#6366f1',
  UNIQUE (project_id, name)
);

CREATE TABLE task_label_links (
  task_id  TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  label_id TEXT NOT NULL REFERENCES task_labels(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);

CREATE TABLE task_comments (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  task_id      TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  author_id    TEXT NOT NULL DEFAULT '',
  author_name  TEXT NOT NULL DEFAULT '',
  body         TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX task_comments_task_idx ON task_comments(task_id, created_at);

CREATE TABLE task_checklist (
  id       TEXT PRIMARY KEY,
  task_id  TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  text     TEXT NOT NULL,
  done     INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX task_checklist_task_idx ON task_checklist(task_id, position);

-- A board is a saved scope over tasks: tasks of its projects, optionally only those carrying one of its labels.
CREATE TABLE boards (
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
CREATE INDEX boards_ws_idx ON boards(workspace_id, created_at);

CREATE TABLE board_views (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  board_id     TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  type         TEXT NOT NULL CHECK (type IN ('board','list','table','timeline','calendar')),
  config       TEXT NOT NULL DEFAULT '{}',
  shared       INTEGER NOT NULL DEFAULT 1,
  owner_id     TEXT NOT NULL DEFAULT '',
  position     INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX board_views_board_idx ON board_views(board_id, position);

-- +goose Down
DROP TABLE board_views;
DROP TABLE boards;
DROP TABLE task_checklist;
DROP TABLE task_comments;
DROP TABLE task_label_links;
DROP TABLE task_labels;
DROP INDEX tasks_parent_idx;
ALTER TABLE tasks DROP COLUMN position;
ALTER TABLE tasks DROP COLUMN recurrence;
ALTER TABLE tasks DROP COLUMN parent_id;
ALTER TABLE tasks DROP COLUMN estimate_minutes;
ALTER TABLE tasks DROP COLUMN start_date;
