-- +goose Up
-- Context engine foundation, CRM, operations and usage.

CREATE TABLE context_records (
  id               TEXT PRIMARY KEY,
  workspace_id     TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id       TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind             TEXT NOT NULL CHECK (kind IN ('note','decision','finding')),
  title            TEXT NOT NULL,
  body             TEXT NOT NULL DEFAULT '',
  severity         TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','superseded','resolved')),
  author_type      TEXT NOT NULL DEFAULT 'user',
  author_id        TEXT NOT NULL DEFAULT '',
  current_revision INTEGER NOT NULL DEFAULT 1,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX context_records_project_idx ON context_records(project_id, kind, updated_at);

CREATE TABLE context_revisions (
  id         TEXT PRIMARY KEY,
  record_id  TEXT NOT NULL REFERENCES context_records(id) ON DELETE CASCADE,
  revision   INTEGER NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL,
  author_type TEXT NOT NULL DEFAULT 'user',
  author_id  TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (record_id, revision)
);

CREATE TABLE evidence_refs (
  id         TEXT PRIMARY KEY,
  record_id  TEXT NOT NULL REFERENCES context_records(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('message','task','execution','file','url')),
  ref        TEXT NOT NULL,
  excerpt    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX evidence_refs_record_idx ON evidence_refs(record_id);

CREATE TABLE checkpoints (
  id              TEXT PRIMARY KEY,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL DEFAULT '',
  label           TEXT NOT NULL,
  snapshot        JSONTEXT NOT NULL DEFAULT '{}',
  created_by      TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX checkpoints_project_idx ON checkpoints(project_id, created_at);

CREATE TABLE crm_stages (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  position     INTEGER NOT NULL,
  kind         TEXT NOT NULL DEFAULT 'open' CHECK (kind IN ('open','won','lost')),
  UNIQUE (workspace_id, name)
);

CREATE TABLE crm_companies (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  domain       TEXT NOT NULL DEFAULT '',
  industry     TEXT NOT NULL DEFAULT '',
  notes        TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX crm_companies_ws_idx ON crm_companies(workspace_id, name);

CREATE TABLE crm_contacts (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  company_id   TEXT REFERENCES crm_companies(id) ON DELETE SET NULL,
  name         TEXT NOT NULL,
  email        TEXT NOT NULL DEFAULT '',
  phone        TEXT NOT NULL DEFAULT '',
  title        TEXT NOT NULL DEFAULT '',
  notes        TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX crm_contacts_ws_idx ON crm_contacts(workspace_id, name);

CREATE TABLE crm_opportunities (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  company_id   TEXT REFERENCES crm_companies(id) ON DELETE SET NULL,
  contact_id   TEXT REFERENCES crm_contacts(id) ON DELETE SET NULL,
  stage_id     TEXT NOT NULL REFERENCES crm_stages(id),
  title        TEXT NOT NULL,
  value_cents  INTEGER NOT NULL DEFAULT 0 CHECK (value_cents >= 0),
  currency     TEXT NOT NULL DEFAULT 'USD',
  close_date   TEXT NOT NULL DEFAULT '',
  notes        TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX crm_opportunities_ws_idx ON crm_opportunities(workspace_id, stage_id);

-- Operations: one extensible record table; `kind` selects a module-defined record type.
CREATE TABLE ops_records (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL,
  title        TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done')),
  priority     TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  owner_id     TEXT REFERENCES employees(id) ON DELETE SET NULL,
  due_date     TEXT NOT NULL DEFAULT '',
  details      TEXT NOT NULL DEFAULT '',
  data         JSONTEXT NOT NULL DEFAULT '{}',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX ops_records_ws_idx ON ops_records(workspace_id, kind, status);

CREATE TABLE usage_events (
  id            TEXT PRIMARY KEY,
  workspace_id  TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  employee_id   TEXT NOT NULL DEFAULT '',
  project_id    TEXT NOT NULL DEFAULT '',
  execution_id  TEXT NOT NULL DEFAULT '',
  provider      TEXT NOT NULL,
  model         TEXT NOT NULL,
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_micros   INTEGER NOT NULL DEFAULT 0,
  simulated     BOOLEAN NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX usage_events_ws_idx ON usage_events(workspace_id, created_at);

-- +goose Down
DROP TABLE usage_events;
DROP TABLE ops_records;
DROP TABLE crm_opportunities;
DROP TABLE crm_contacts;
DROP TABLE crm_companies;
DROP TABLE crm_stages;
DROP TABLE checkpoints;
DROP TABLE evidence_refs;
DROP TABLE context_revisions;
DROP TABLE context_records;
