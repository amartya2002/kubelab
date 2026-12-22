-- +goose Up
ALTER TABLE provider_configs ADD COLUMN compact_threshold REAL;

-- +goose Down
ALTER TABLE provider_configs DROP COLUMN compact_threshold;
