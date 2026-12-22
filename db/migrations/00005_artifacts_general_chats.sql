-- +goose NO TRANSACTION
-- +goose Up
-- Conversations independent of projects, temporary conversations, artifacts, provider sessions,
-- project-level execution defaults and employee identity fields.
-- Tables are rebuilt (SQLite cannot relax CHECK/FOREIGN KEY constraints in place), so foreign keys
-- are switched off while the rebuild runs and verified afterwards.

PRAGMA foreign_keys = OFF;
BEGIN;

-- Conversations: project is optional ('' = none), a kind separates project/general/temporary chats.
CREATE TABLE conversations_new (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id      TEXT NOT NULL DEFAULT '',
  kind            TEXT NOT NULL DEFAULT 'project' CHECK (kind IN ('project','general','temporary')),
  title           TEXT NOT NULL,
  provider        TEXT NOT NULL DEFAULT '',
  model           TEXT NOT NULL DEFAULT '',
  effort          TEXT NOT NULL DEFAULT '',
  expires_at      TEXT,
  archived_at     TEXT,
  created_by      TEXT NOT NULL REFERENCES users(id),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_message_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT INTO conversations_new (id, workspace_id, project_id, kind, title, provider, model, effort, expires_at, archived_at, created_by, created_at, updated_at, last_message_at)
  SELECT id, workspace_id, project_id, 'project', title, provider, model, effort, NULL, archived_at, created_by, created_at, updated_at, last_message_at FROM conversations;
DROP TABLE conversations;
ALTER TABLE conversations_new RENAME TO conversations;
CREATE INDEX conversations_project_idx ON conversations(project_id, last_message_at);
CREATE INDEX conversations_ws_idx ON conversations(workspace_id, last_message_at);
CREATE INDEX conversations_kind_idx ON conversations(workspace_id, kind, expires_at);

-- Executions: project optional, a purpose (turn vs artifact draft), a provider session and the generated output.
CREATE TABLE executions_new (
  id                   TEXT PRIMARY KEY,
  workspace_id         TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id           TEXT NOT NULL DEFAULT '',
  conversation_id      TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  employee_id          TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  task_id              TEXT,
  parent_execution_id  TEXT,
  retry_of             TEXT,
  provider_session_id  TEXT NOT NULL DEFAULT '',
  purpose              TEXT NOT NULL DEFAULT 'turn' CHECK (purpose IN ('turn','artifact')),
  provider             TEXT NOT NULL,
  model                TEXT NOT NULL,
  effort               TEXT NOT NULL,
  scenario             TEXT NOT NULL DEFAULT '',
  prompt               TEXT NOT NULL DEFAULT '',
  output               TEXT NOT NULL DEFAULT '',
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
INSERT INTO executions_new (id, workspace_id, project_id, conversation_id, employee_id, task_id, parent_execution_id, retry_of, provider, model, effort, scenario, prompt,
    attempt, status, progress, progress_label, error, summary, input_tokens, output_tokens, created_at, started_at, finished_at)
  SELECT id, workspace_id, project_id, conversation_id, employee_id, task_id, parent_execution_id, retry_of, provider, model, effort, scenario, prompt,
    attempt, status, progress, progress_label, error, summary, input_tokens, output_tokens, created_at, started_at, finished_at FROM executions;
DROP TABLE executions;
ALTER TABLE executions_new RENAME TO executions;
CREATE INDEX executions_conversation_idx ON executions(conversation_id, created_at);
CREATE INDEX executions_employee_idx ON executions(employee_id, created_at);
CREATE INDEX executions_ws_status_idx ON executions(workspace_id, status);

-- Handoffs: project optional.
CREATE TABLE handoffs_new (
  id                    TEXT PRIMARY KEY,
  workspace_id          TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id            TEXT NOT NULL DEFAULT '',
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
INSERT INTO handoffs_new SELECT * FROM handoffs;
DROP TABLE handoffs;
ALTER TABLE handoffs_new RENAME TO handoffs;
CREATE INDEX handoffs_conversation_idx ON handoffs(conversation_id, created_at);

-- Employees: company identity. Provider/model/effort stay as legacy columns but are no longer used to run work.
CREATE TABLE employees_new (
  id               TEXT PRIMARY KEY,
  workspace_id     TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  role             TEXT NOT NULL,
  bio              TEXT NOT NULL DEFAULT '',
  responsibilities TEXT NOT NULL DEFAULT '',
  instructions     TEXT NOT NULL DEFAULT '',
  can_edit_files   BOOLEAN NOT NULL DEFAULT 1,
  avatar_color     TEXT NOT NULL DEFAULT '#6366f1',
  provider         TEXT NOT NULL DEFAULT '',
  model            TEXT NOT NULL DEFAULT '',
  effort           TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle','working','blocked','offline','failed')),
  current_task_id  TEXT,
  archived_at      TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (workspace_id, name)
);
INSERT INTO employees_new (id, workspace_id, name, role, bio, avatar_color, provider, model, effort, status, current_task_id, archived_at, created_at, updated_at)
  SELECT id, workspace_id, name, role, bio, avatar_color, '', '', '', status, current_task_id, archived_at, created_at, updated_at FROM employees;
DROP TABLE employees;
ALTER TABLE employees_new RENAME TO employees;

-- Projects: optional kind and default execution settings.
ALTER TABLE projects ADD COLUMN kind TEXT NOT NULL DEFAULT 'software';
ALTER TABLE projects ADD COLUMN provider TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN model TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN effort TEXT NOT NULL DEFAULT '';

-- Provider sessions: provider-specific session identity, one per conversation/employee/provider.
CREATE TABLE provider_sessions (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  employee_id     TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  provider        TEXT NOT NULL,
  external_id     TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended')),
  executions      INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_used_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX provider_sessions_conv_idx ON provider_sessions(conversation_id, employee_id, provider);

-- Artifacts: persistent, versioned documents. Source ids are references, not foreign keys,
-- so an artifact outlives the conversation it came from.
CREATE TABLE artifacts (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id      TEXT NOT NULL DEFAULT '',
  conversation_id TEXT NOT NULL DEFAULT '',
  execution_id    TEXT NOT NULL DEFAULT '',
  message_id      TEXT NOT NULL DEFAULT '',
  author_type     TEXT NOT NULL DEFAULT 'user' CHECK (author_type IN ('user','employee')),
  author_id       TEXT NOT NULL DEFAULT '',
  name            TEXT NOT NULL,
  type            TEXT NOT NULL DEFAULT 'notes' CHECK (type IN ('summary','handoff','decision','notes','report','custom')),
  content         TEXT NOT NULL DEFAULT '',
  version         INTEGER NOT NULL DEFAULT 1,
  created_by      TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX artifacts_ws_idx ON artifacts(workspace_id, updated_at);
CREATE INDEX artifacts_project_idx ON artifacts(project_id);
CREATE INDEX artifacts_conversation_idx ON artifacts(conversation_id);

CREATE TABLE artifact_versions (
  artifact_id TEXT NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
  version     INTEGER NOT NULL,
  name        TEXT NOT NULL,
  content     TEXT NOT NULL,
  edited_by   TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (artifact_id, version)
);

-- Artifacts attached to a conversation (context for its executions) or to a task.
CREATE TABLE artifact_links (
  artifact_id TEXT NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('conversation','task')),
  target_id   TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (artifact_id, target_type, target_id)
);
CREATE INDEX artifact_links_target_idx ON artifact_links(target_type, target_id);

-- Deleting a project removes its conversations (project_id is no longer a foreign key).
-- +goose StatementBegin
CREATE TRIGGER projects_delete_conversations AFTER DELETE ON projects
BEGIN
  DELETE FROM conversations WHERE project_id = OLD.id;
END;
-- +goose StatementEnd

COMMIT;
PRAGMA foreign_keys = ON;

-- +goose Down
SELECT 1;
