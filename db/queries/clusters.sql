-- name: CreateClusterConnection :one
INSERT INTO cluster_connections (id, workspace_id, name, provider_id, safety_class, context_name, endpoint, encrypted_kubeconfig, runtime, created_by)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: ListClusterConnections :many
SELECT * FROM cluster_connections WHERE workspace_id = ? AND status != 'deleted' AND deleted_at IS NULL ORDER BY updated_at DESC, id DESC;

-- name: GetClusterConnection :one
SELECT * FROM cluster_connections WHERE workspace_id = ? AND id = ? AND status = 'active' AND deleted_at IS NULL;

-- name: GetClusterConnectionForDeletion :one
SELECT * FROM cluster_connections WHERE workspace_id = ? AND id = ?;

-- name: BeginClusterConnectionDeletion :one
UPDATE cluster_connections SET status = 'deleting', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE cluster_connections.workspace_id = ? AND cluster_connections.id = ? AND cluster_connections.status = 'active' AND cluster_connections.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM lab_sessions
    WHERE lab_sessions.workspace_id = cluster_connections.workspace_id
      AND lab_sessions.cluster_connection_id = cluster_connections.id
      AND lab_sessions.status != 'TERMINATED'
  )
RETURNING *;

-- name: MarkClusterConnectionDeleted :one
UPDATE cluster_connections SET status = 'deleted', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? AND status = 'deleting' AND deleted_at IS NULL RETURNING *;
