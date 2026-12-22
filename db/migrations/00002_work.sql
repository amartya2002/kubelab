-- +goose Up
-- Work: projects, teams, employees, tasks.

CREATE TABLE projects (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('planning','active','paused','completed','archived')),
  directory    TEXT NOT NULL DEFAULT '',
  color        TEXT NOT NULL DEFAULT '#6366f1',
  archived_at  TEXT,
  created_by   TEXT NOT NULL REFERENCES users(id),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX projects_ws_idx ON projects(workspace_id, archived_at);

CREATE TABLE teams (
  id               TEXT PRIMARY KEY,
  workspace_id     TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  description      TEXT NOT NULL DEFAULT '',
  responsibilities TEXT NOT NULL DEFAULT '',
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (workspace_id, name)
);

CREATE TABLE employees (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  role            TEXT NOT NULL,
  bio             TEXT NOT NULL DEFAULT '',
  avatar_color    TEXT NOT NULL DEFAULT '#6366f1',
  provider        TEXT NOT NULL DEFAULT 'mock',
  model           TEXT NOT NULL DEFAULT 'mock-1',
  effort          TEXT NOT NULL DEFAULT 'medium' CHECK (effort IN ('low','medium','high')),
  status          TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle','working','blocked','offline')),
  current_task_id TEXT,
  archived_at     TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (workspace_id, name)
);

CREATE TABLE team_members (
  team_id     TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (team_id, employee_id)
);
CREATE INDEX team_members_employee_idx ON team_members(employee_id);

CREATE TABLE project_teams (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  team_id    TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (project_id, team_id)
);
CREATE INDEX project_teams_team_idx ON project_teams(team_id);

CREATE TABLE project_employees (
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (project_id, employee_id)
);
CREATE INDEX project_employees_employee_idx ON project_employees(employee_id);

CREATE TABLE tasks (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  conversation_id TEXT,
  title           TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','blocked','in_review','done','failed','cancelled')),
  priority        TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  assignee_id     TEXT REFERENCES employees(id) ON DELETE SET NULL,
  source          TEXT NOT NULL DEFAULT 'user' CHECK (source IN ('user','execution','handoff')),
  blocker         TEXT NOT NULL DEFAULT '',
  due_date        TEXT NOT NULL DEFAULT '',
  created_by      TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  completed_at    TEXT
);
CREATE INDEX tasks_project_idx ON tasks(project_id, status);
CREATE INDEX tasks_assignee_idx ON tasks(assignee_id, status);
CREATE INDEX tasks_ws_idx ON tasks(workspace_id, status);

CREATE TABLE task_dependencies (
  task_id            TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  depends_on_task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, depends_on_task_id),
  CHECK (task_id <> depends_on_task_id)
);
CREATE INDEX task_dependencies_dep_idx ON task_dependencies(depends_on_task_id);

-- +goose Down
DROP TABLE task_dependencies;
DROP TABLE tasks;
DROP TABLE project_employees;
DROP TABLE project_teams;
DROP TABLE team_members;
DROP TABLE employees;
DROP TABLE teams;
DROP TABLE projects;
