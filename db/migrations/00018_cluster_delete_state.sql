-- +goose Up
ALTER TABLE cluster_connections ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','deleting','deleted'));

-- +goose Down
ALTER TABLE cluster_connections DROP COLUMN status;
