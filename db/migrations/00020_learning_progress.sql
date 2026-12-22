-- +goose Up
-- Per-user learning progress across question packages, DSA topics and system design topics.
-- XP is awarded once per (item, action) by the API; the event log drives streaks and heatmaps.

CREATE TABLE learning_progress (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_kind    TEXT NOT NULL CHECK (item_kind IN ('question', 'dsa', 'sysdesign')),
  item_id      TEXT NOT NULL,
  completed    INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  bookmarked   INTEGER NOT NULL DEFAULT 0 CHECK (bookmarked IN (0, 1)),
  best_score   INTEGER NOT NULL DEFAULT 0 CHECK (best_score >= 0 AND best_score <= 100),
  completed_at TEXT,
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (workspace_id, user_id, item_kind, item_id)
);

CREATE TABLE learning_events (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_kind    TEXT NOT NULL,
  item_id      TEXT NOT NULL,
  action       TEXT NOT NULL,
  xp           INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX learning_events_user_idx ON learning_events(workspace_id, user_id, created_at DESC);
CREATE UNIQUE INDEX learning_events_award_once ON learning_events(workspace_id, user_id, item_kind, item_id, action) WHERE xp > 0;

-- +goose Down
DROP TABLE learning_events;
DROP TABLE learning_progress;
