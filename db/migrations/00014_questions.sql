-- +goose Up
-- Versioned question packages are inert content until a later sandbox-testing and approval flow.

CREATE TABLE questions (
  id                TEXT PRIMARY KEY,
  workspace_id      TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  package_id        TEXT NOT NULL,
  version           TEXT NOT NULL,
  title             TEXT NOT NULL,
  question_type     TEXT NOT NULL,
  difficulty        TEXT NOT NULL,
  description       TEXT NOT NULL,
  tags              JSONTEXT NOT NULL DEFAULT '[]',
  collections       JSONTEXT NOT NULL DEFAULT '[]',
  estimated_minutes INTEGER NOT NULL DEFAULT 0 CHECK (estimated_minutes >= 0),
  points            INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  status            TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  package           JSONTEXT NOT NULL,
  package_hash      TEXT NOT NULL,
  created_by        TEXT NOT NULL REFERENCES users(id),
  published_at      TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(workspace_id, package_id, version),
  UNIQUE(workspace_id, package_hash)
);

CREATE INDEX questions_workspace_status_idx ON questions(workspace_id, status, updated_at DESC);
CREATE INDEX questions_workspace_package_idx ON questions(workspace_id, package_id, version);

-- +goose Down
DROP TABLE questions;
