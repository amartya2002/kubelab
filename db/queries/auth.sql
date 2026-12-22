-- name: CountUsers :one
SELECT COUNT(*) FROM users;

-- name: CreateUser :one
INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?) RETURNING *;

-- name: GetUser :one
SELECT * FROM users WHERE id = ?;

-- name: GetUserByEmail :one
SELECT * FROM users WHERE email = ?;

-- name: GetFirstUser :one
SELECT * FROM users ORDER BY created_at, id LIMIT 1;

-- name: UpdateUserPassword :exec
UPDATE users SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?;

-- name: UpdateUserProfile :one
UPDATE users SET name = ?, email = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? RETURNING *;

-- name: CreateSession :one
INSERT INTO sessions (id, token_hash, user_id, csrf_token, user_agent, expires_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetSessionByTokenHash :one
SELECT sqlc.embed(sessions), sqlc.embed(users)
FROM sessions JOIN users ON users.id = sessions.user_id
WHERE sessions.token_hash = ? AND sessions.revoked_at IS NULL;

-- name: TouchSession :exec
UPDATE sessions SET last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?;

-- name: ListSessions :many
SELECT * FROM sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now') ORDER BY created_at DESC;

-- name: RevokeSession :execrows
UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND user_id = ? AND revoked_at IS NULL;

-- name: RevokeOtherSessions :exec
UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND id <> ? AND revoked_at IS NULL;

-- name: DeleteStaleSessions :exec
DELETE FROM sessions WHERE expires_at < strftime('%Y-%m-%dT%H:%M:%fZ','now') OR revoked_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days');

-- name: CreateWorkspace :one
INSERT INTO workspaces (id, name, slug, description, settings, is_demo, created_by) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: AddWorkspaceMember :exec
INSERT INTO workspace_members (workspace_id, user_id, role) VALUES (?, ?, ?);

-- name: ListWorkspacesForUser :many
SELECT w.* FROM workspaces w JOIN workspace_members m ON m.workspace_id = w.id WHERE m.user_id = ? ORDER BY w.created_at, w.id;

-- name: GetMembership :one
SELECT * FROM workspace_members WHERE workspace_id = ? AND user_id = ?;

-- name: GetWorkspace :one
SELECT * FROM workspaces WHERE id = ?;

-- name: WorkspaceSlugExists :one
SELECT COUNT(*) FROM workspaces WHERE slug = ?;

-- name: UpdateWorkspace :one
UPDATE workspaces SET name = ?, description = ?, settings = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? RETURNING *;

-- name: DeleteWorkspace :exec
DELETE FROM workspaces WHERE id = ?;

-- name: ListDemoWorkspaces :many
SELECT * FROM workspaces WHERE is_demo = 1;

-- name: GetSetting :one
SELECT * FROM app_settings WHERE key = ?;

-- name: ListSettings :many
SELECT * FROM app_settings;

-- name: UpsertSetting :exec
INSERT INTO app_settings (key, value) VALUES (?, ?)
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now');

-- name: ListProviderConfigs :many
SELECT * FROM provider_configs WHERE workspace_id = ?;

-- name: UpsertProviderConfig :one
INSERT INTO provider_configs (workspace_id, provider_id, enabled, default_model, default_effort, executable_path, compact_threshold)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(workspace_id, provider_id) DO UPDATE SET enabled = excluded.enabled, default_model = excluded.default_model,
  default_effort = excluded.default_effort, executable_path = excluded.executable_path, compact_threshold = excluded.compact_threshold, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
RETURNING *;
