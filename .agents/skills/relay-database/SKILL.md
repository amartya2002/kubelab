---
name: relay-database
description: Use for Relay SQLite migrations, sqlc queries, seed/reset behavior, schema changes, or database troubleshooting. Preserve migration order and keep destructive operations explicit.
---

# Relay database

1. Inspect `db/migrations`, `db/queries`, `internal/db`, and `internal/demo` before editing.
2. Add a new goose migration for schema changes. Do not edit an applied migration.
3. Run `make sqlc` after query changes. Run `go test ./internal/...` after store or migration changes.
4. Use `make seed` and `make reset-demo` for demo fixtures. Use `make reset-db DB=/absolute/path/relay.db` only for a full local database reset.
5. Verify migration state with `make migrate-status DB=/absolute/path/relay.db` when manual goose control is needed.

Done means migration order is valid, generated code matches SQL, destructive commands require confirmation, and relevant tests pass.
