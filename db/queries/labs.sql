-- name: CreateLabSession :one
INSERT INTO lab_sessions (id, workspace_id, question_id, cluster_connection_id, namespace, status, created_by)
VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: CreateLabSessionOnActiveCluster :one
INSERT INTO lab_sessions (id, workspace_id, question_id, cluster_connection_id, namespace, status, created_by)
SELECT ?, ?, ?, ?, ?, ?, ?
WHERE EXISTS (
  SELECT 1 FROM cluster_connections
  WHERE cluster_connections.workspace_id = ? AND cluster_connections.id = ? AND cluster_connections.status = 'active' AND cluster_connections.deleted_at IS NULL
)
RETURNING *;

-- name: GetLabSession :one
SELECT * FROM lab_sessions WHERE workspace_id = ? AND id = ?;

-- name: ListLabSessions :many
SELECT * FROM lab_sessions WHERE workspace_id = ? ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?;

-- name: UpdateLabSessionStatus :one
UPDATE lab_sessions SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: BeginLabInitialization :one
UPDATE lab_sessions SET status = 'INITIALIZING', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? AND setup_applied_at IS NULL AND status IN ('CREATED', 'FAILED') RETURNING *;

-- name: MarkLabSetupApplied :one
UPDATE lab_sessions
SET status = 'CREATED', setup_applied_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? AND status = 'INITIALIZING' AND setup_applied_at IS NULL
RETURNING *;

-- name: CountOpenLabSessionsForCluster :one
SELECT COUNT(*) FROM lab_sessions
WHERE workspace_id = ? AND cluster_connection_id = ? AND status != 'TERMINATED';
