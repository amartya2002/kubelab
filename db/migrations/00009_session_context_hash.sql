-- +goose Up
-- Hash of the instructions/context block last sent to the provider session, so it is sent once, not every turn.
ALTER TABLE provider_sessions ADD COLUMN context_hash TEXT NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE provider_sessions DROP COLUMN context_hash;
