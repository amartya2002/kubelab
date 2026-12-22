-- +goose Up
ALTER TABLE lab_sessions ADD COLUMN setup_applied_at TEXT;

-- +goose Down
ALTER TABLE lab_sessions DROP COLUMN setup_applied_at;
