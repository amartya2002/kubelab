# Relay agent guide

Relay is a Go service with an embedded React/Vite app. The Go service owns the API, WebSockets, CLI, migrations, and runtime data. The web app proxies `/api` and `/ws` to the dev API.

CLI and TUI development is paused. Reopening that scope requires a full architecture change first. Do not make CLI/TUI feature or maintenance changes meanwhile.

## Commands

- `make dev`: run Air for Go reload and Vite for web reload.
- `make seed`: create sample workspace data through `relay demo seed`.
- `make reset-demo`: remove demo workspaces through `relay demo reset --yes`.
- `make reset-db DB=/absolute/path/relay.db`: delete one SQLite database after confirmation.
- `make test`: run Go tests, web typecheck, lint, and unit tests.
- `make lint`: run Go vet and web lint.
- `make generate`: regenerate sqlc and the typed OpenAPI client.
- `make build`: build the web app, embed it, and build `bin/relay`.

Read `.agents/skills/relay-development/SKILL.md` for feature and verification work. Read `.agents/skills/relay-database/SKILL.md` before migrations, seed data, or database reset work.

## Boundaries

- Keep runtime data outside source control. Use `RELAY_HOME` for isolated tests or local experiments.
- Keep CLI/TUI work paused until its architecture is redesigned.
- Migrations live in `db/migrations`; SQL queries live in `db/queries`; generated store code lives in `internal/store`.
- Update `api/openapi.json` before running `make generate-api` when an API contract changes.
- Keep demo fixtures behind `internal/demo`; do not mix them into production workspace creation.
- Run the narrowest relevant test first, then `make test` for cross-layer changes.
