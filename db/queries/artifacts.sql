-- name: CreateArtifact :one
INSERT INTO artifacts (id, workspace_id, project_id, conversation_id, execution_id, message_id, author_type, author_id, name, type, content, created_by)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetArtifact :one
SELECT * FROM artifacts WHERE workspace_id = ? AND id = ?;

-- name: UpdateArtifact :one
UPDATE artifacts SET name = ?, type = ?, content = ?, version = version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteArtifact :execrows
DELETE FROM artifacts WHERE workspace_id = ? AND id = ?;

-- name: AddArtifactVersion :exec
INSERT INTO artifact_versions (artifact_id, version, name, content, edited_by) VALUES (?, ?, ?, ?, ?);

-- name: ListArtifactVersions :many
SELECT * FROM artifact_versions WHERE artifact_id = ? ORDER BY version DESC;

-- name: ListArtifacts :many
SELECT a.*, COALESCE(e.name, '') AS author_name, COALESCE(p.name, '') AS project_name, COALESCE(c.title, '') AS conversation_title
FROM artifacts a
LEFT JOIN employees e ON a.author_type = 'employee' AND e.id = a.author_id
LEFT JOIN projects p ON p.id = a.project_id
LEFT JOIN conversations c ON c.id = a.conversation_id
WHERE a.workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(project_id) AS TEXT) = '' OR a.project_id = sqlc.arg(project_id))
  AND (CAST(sqlc.arg(conversation_id) AS TEXT) = '' OR a.conversation_id = sqlc.arg(conversation_id))
  AND (CAST(sqlc.arg(type) AS TEXT) = '' OR a.type = sqlc.arg(type))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR a.name LIKE '%' || sqlc.arg(q) || '%' OR a.content LIKE '%' || sqlc.arg(q) || '%')
ORDER BY a.updated_at DESC, a.id
LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: ListLinkedArtifacts :many
SELECT a.* FROM artifacts a JOIN artifact_links l ON l.artifact_id = a.id
WHERE l.target_type = ? AND l.target_id = ? ORDER BY l.created_at, a.name;

-- name: LinkArtifact :exec
INSERT OR IGNORE INTO artifact_links (artifact_id, target_type, target_id) VALUES (?, ?, ?);

-- name: UnlinkArtifact :exec
DELETE FROM artifact_links WHERE artifact_id = ? AND target_type = ? AND target_id = ?;

-- name: ListArtifactLinks :many
SELECT * FROM artifact_links WHERE artifact_id = ?;

-- name: FindProviderSession :one
SELECT * FROM provider_sessions WHERE conversation_id = ? AND employee_id = ? AND provider = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1;

-- name: GetProviderSession :one
SELECT * FROM provider_sessions WHERE id = ?;

-- name: CreateProviderSession :one
INSERT INTO provider_sessions (id, workspace_id, conversation_id, employee_id, provider) VALUES (?, ?, ?, ?, ?) RETURNING *;

-- name: TouchProviderSession :exec
UPDATE provider_sessions SET executions = executions + 1, last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?;

-- name: SetProviderSessionExternalID :exec
UPDATE provider_sessions SET external_id = ?, last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?;

-- name: EndProviderSession :exec
UPDATE provider_sessions SET status = 'ended', last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?;

-- name: ListConversationSessions :many
SELECT * FROM provider_sessions WHERE conversation_id = ? ORDER BY created_at;

-- name: SetExecutionOutput :exec
UPDATE executions SET output = ? WHERE id = ?;

-- name: ListEmployeeExecutionsDetailed :many
SELECT x.*, COALESCE(c.title, '') AS conversation_title, COALESCE(c.kind, '') AS conversation_kind, COALESCE(p.name, '') AS project_name
FROM executions x
LEFT JOIN conversations c ON c.id = x.conversation_id
LEFT JOIN projects p ON p.id = x.project_id
WHERE x.employee_id = sqlc.arg(employee_id) AND x.purpose = 'turn'
ORDER BY x.created_at DESC LIMIT sqlc.arg(lim);

-- name: ListActiveWorkspaceExecutions :many
SELECT x.*, COALESCE(c.title, '') AS conversation_title, COALESCE(c.kind, '') AS conversation_kind, COALESCE(p.name, '') AS project_name,
  COALESCE(t.title, '') AS task_title
FROM executions x
LEFT JOIN conversations c ON c.id = x.conversation_id
LEFT JOIN projects p ON p.id = x.project_id
LEFT JOIN tasks t ON t.id = x.task_id
WHERE x.workspace_id = ? AND x.status IN ('queued','running','blocked')
ORDER BY x.created_at;

-- name: ListEmployeeConversations :many
SELECT DISTINCT c.*, COALESCE(p.name, '') AS project_name
FROM conversations c
JOIN conversation_participants cp ON cp.conversation_id = c.id
LEFT JOIN projects p ON p.id = c.project_id
WHERE cp.employee_id = ? AND c.kind != 'temporary' AND c.archived_at IS NULL
ORDER BY c.last_message_at DESC LIMIT 50;

-- name: LastEmployeeExecutionStatus :one
SELECT status FROM executions WHERE employee_id = ? AND purpose = 'turn' AND status IN ('completed','failed','cancelled') ORDER BY finished_at DESC, created_at DESC LIMIT 1;

-- name: ListExpiredTemporaryConversations :many
SELECT * FROM conversations WHERE kind = 'temporary' AND expires_at IS NOT NULL AND expires_at < ?;

-- name: SetProviderSessionContextHash :exec
UPDATE provider_sessions SET context_hash = ? WHERE id = ?;
