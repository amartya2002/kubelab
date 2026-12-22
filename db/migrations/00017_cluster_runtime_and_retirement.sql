-- +goose Up
-- Existing connections predate runtime tracking, so an empty runtime deliberately means unknown.
-- Deletion refuses to guess which container runtime owns an old cluster.
ALTER TABLE cluster_connections ADD COLUMN runtime TEXT NOT NULL DEFAULT '' CHECK (runtime IN ('', 'docker', 'podman'));
ALTER TABLE cluster_connections ADD COLUMN deleted_at TEXT;

-- +goose Down
ALTER TABLE cluster_connections DROP COLUMN deleted_at;
ALTER TABLE cluster_connections DROP COLUMN runtime;
