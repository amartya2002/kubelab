-- +goose Up
-- Add parent_id for hierarchical projects and teams (sub-projects / organizational units)

ALTER TABLE projects ADD COLUMN parent_id TEXT REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX projects_parent_idx ON projects(parent_id);

ALTER TABLE teams ADD COLUMN parent_id TEXT REFERENCES teams(id) ON DELETE CASCADE;
CREATE INDEX teams_parent_idx ON teams(parent_id);

-- +goose Down
DROP INDEX IF EXISTS teams_parent_idx;
DROP INDEX IF EXISTS projects_parent_idx;
-- SQLite doesn't support DROP COLUMN easily, so recreate tables in down migration if needed
