-- name: CreateConversation :one
INSERT INTO conversations (id, workspace_id, project_id, kind, title, provider, model, effort, expires_at, created_by)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetConversation :one
SELECT * FROM conversations WHERE workspace_id = ? AND id = ?;

-- name: UpdateConversation :one
UPDATE conversations SET title = ?, provider = ?, model = ?, effort = ?, archived_at = ?, kind = ?, expires_at = ?,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: TouchConversation :exec
UPDATE conversations SET last_message_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  expires_at = CASE WHEN kind = 'temporary' THEN strftime('%Y-%m-%dT%H:%M:%SZ','now','+1 day') ELSE expires_at END
WHERE id = ?;

-- name: DeleteConversation :execrows
DELETE FROM conversations WHERE workspace_id = ? AND id = ?;

-- name: ListConversations :many
SELECT c.*,
  COALESCE((SELECT m.content FROM messages m WHERE m.conversation_id = c.id AND m.kind = 'text' ORDER BY m.id DESC LIMIT 1), '') AS last_message,
  CAST((SELECT COUNT(*) FROM executions x WHERE x.conversation_id = c.id AND x.status IN ('queued','running','blocked')) AS INTEGER) AS active_executions
FROM conversations c
WHERE c.workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(project_id) AS TEXT) = '' OR c.project_id = sqlc.arg(project_id))
  AND (CAST(sqlc.arg(include_archived) AS INTEGER) = 1 OR c.archived_at IS NULL)
  AND (CAST(sqlc.arg(kind) AS TEXT) = '' AND c.kind != 'temporary' OR c.kind = sqlc.arg(kind))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR c.title LIKE '%' || sqlc.arg(q) || '%'
       OR EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id AND m.kind = 'text' AND m.content LIKE '%' || sqlc.arg(q) || '%'))
ORDER BY c.last_message_at DESC, c.id
LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountConversations :one
SELECT COUNT(*) FROM conversations c
WHERE c.workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(project_id) AS TEXT) = '' OR c.project_id = sqlc.arg(project_id))
  AND (CAST(sqlc.arg(include_archived) AS INTEGER) = 1 OR c.archived_at IS NULL)
  AND (CAST(sqlc.arg(kind) AS TEXT) = '' AND c.kind != 'temporary' OR c.kind = sqlc.arg(kind))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR c.title LIKE '%' || sqlc.arg(q) || '%'
       OR EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id AND m.kind = 'text' AND m.content LIKE '%' || sqlc.arg(q) || '%'));

-- name: ListConversationParticipants :many
SELECT e.* FROM employees e JOIN conversation_participants p ON p.employee_id = e.id WHERE p.conversation_id = ? ORDER BY p.created_at, e.name;

-- name: ClearConversationParticipants :exec
DELETE FROM conversation_participants WHERE conversation_id = ?;

-- name: AddConversationParticipant :exec
INSERT OR IGNORE INTO conversation_participants (conversation_id, employee_id) VALUES (?, ?);

-- name: CreateMessage :one
INSERT INTO messages (id, workspace_id, conversation_id, author_type, author_id, kind, content, status, execution_id, metadata)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetMessage :one
SELECT * FROM messages WHERE workspace_id = ? AND id = ?;

-- name: UpdateMessageContent :exec
UPDATE messages SET content = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?;

-- name: FinishMessage :one
UPDATE messages SET content = ?, status = ?, metadata = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? RETURNING *;

-- name: UpdateMessageMetadata :one
UPDATE messages SET metadata = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? RETURNING *;

-- name: ListMessages :many
SELECT * FROM messages
WHERE conversation_id = sqlc.arg(conversation_id) AND (CAST(sqlc.arg(before) AS TEXT) = '' OR id < sqlc.arg(before))
ORDER BY id DESC LIMIT sqlc.arg(lim);

-- name: SearchMessages :many
SELECT m.*, c.title AS conversation_title, c.project_id AS project_id FROM messages m JOIN conversations c ON c.id = m.conversation_id
WHERE m.workspace_id = sqlc.arg(workspace_id) AND m.kind = 'text' AND m.content LIKE '%' || sqlc.arg(q) || '%'
ORDER BY m.id DESC LIMIT sqlc.arg(lim);

-- name: CreateExecution :one
INSERT INTO executions (id, workspace_id, project_id, conversation_id, employee_id, task_id, parent_execution_id, retry_of,
  provider_session_id, purpose, provider, model, effort, scenario, prompt, attempt)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetExecution :one
SELECT * FROM executions WHERE workspace_id = ? AND id = ?;

-- name: GetExecutionByID :one
SELECT * FROM executions WHERE id = ?;

-- name: SetExecutionStatus :one
UPDATE executions SET status = sqlc.arg(status), error = sqlc.arg(error), summary = sqlc.arg(summary),
  started_at = CASE WHEN started_at IS NULL AND sqlc.arg(status) = 'running' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE started_at END,
  finished_at = CASE WHEN sqlc.arg(status) = 'completed' OR sqlc.arg(status) = 'failed' OR sqlc.arg(status) = 'cancelled' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE finished_at END
WHERE id = sqlc.arg(id) RETURNING *;

-- name: SetExecutionProgress :exec
UPDATE executions SET progress = ?, progress_label = ? WHERE id = ?;

-- name: SetExecutionTokens :exec
UPDATE executions SET input_tokens = ?, output_tokens = ? WHERE id = ?;

-- name: SetExecutionTask :exec
UPDATE executions SET task_id = ? WHERE id = ?;

-- name: ListConversationExecutions :many
SELECT * FROM executions WHERE conversation_id = ? ORDER BY created_at, id;

-- name: ListActiveExecutions :many
SELECT * FROM executions WHERE workspace_id = ? AND status IN ('queued','running','blocked') ORDER BY created_at;

-- name: ListEmployeeExecutions :many
SELECT * FROM executions WHERE employee_id = ? ORDER BY created_at DESC LIMIT ?;

-- name: CountActiveExecutionsAll :one
SELECT COUNT(*) FROM executions WHERE status IN ('queued','running','blocked');

-- name: InterruptStaleExecutions :exec
UPDATE executions SET status = 'failed', error = 'Relay restarted while this execution was in progress.',
  finished_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE status IN ('queued','running','blocked');

-- name: CancelOpenBlockers :exec
UPDATE blockers SET status = 'cancelled', resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE status = 'open';

-- name: StreamingMessagesToFailed :exec
UPDATE messages SET status = 'failed' WHERE status = 'streaming';

-- name: CreateBlocker :one
INSERT INTO blockers (id, workspace_id, conversation_id, execution_id, employee_id, task_id, message_id, question, options)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetBlocker :one
SELECT * FROM blockers WHERE workspace_id = ? AND id = ?;

-- name: ResolveBlocker :one
UPDATE blockers SET status = 'resolved', answer = ?, resolved_by = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE id = ? AND status = 'open' RETURNING *;

-- name: ListBlockers :many
SELECT * FROM blockers WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(conversation_id) AS TEXT) = '' OR conversation_id = sqlc.arg(conversation_id))
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR status = sqlc.arg(status))
ORDER BY created_at DESC LIMIT 100;

-- name: CreateHandoff :one
INSERT INTO handoffs (id, workspace_id, project_id, conversation_id, from_employee_id, to_employee_id, from_execution_id, task_id, title, request)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: UpdateHandoff :one
UPDATE handoffs SET status = sqlc.arg(status), to_execution_id = sqlc.arg(to_execution_id), result = sqlc.arg(result),
  completed_at = CASE WHEN sqlc.arg(status) = 'completed' OR sqlc.arg(status) = 'failed' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE completed_at END
WHERE id = sqlc.arg(id) RETURNING *;

-- name: ListHandoffs :many
SELECT * FROM handoffs WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(conversation_id) AS TEXT) = '' OR conversation_id = sqlc.arg(conversation_id))
  AND (CAST(sqlc.arg(project_id) AS TEXT) = '' OR project_id = sqlc.arg(project_id))
ORDER BY created_at DESC LIMIT 100;

-- name: InsertEvent :one
INSERT INTO events (id, workspace_id, type, project_id, conversation_id, employee_id, task_id, execution_id, actor_type, actor_id, summary, is_activity, payload, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: ListEventsSince :many
SELECT * FROM events WHERE workspace_id = ? AND seq > ? ORDER BY seq LIMIT ?;

-- name: MaxEventSeq :one
SELECT CAST(COALESCE(MAX(seq), 0) AS INTEGER) FROM events WHERE workspace_id = ?;

-- name: ListActivity :many
SELECT * FROM events
WHERE workspace_id = sqlc.arg(workspace_id) AND is_activity = 1
  AND (CAST(sqlc.arg(project_id) AS TEXT) = '' OR project_id = sqlc.arg(project_id))
  AND (CAST(sqlc.arg(employee_id) AS TEXT) = '' OR employee_id = sqlc.arg(employee_id))
  AND (CAST(sqlc.arg(task_id) AS TEXT) = '' OR task_id = sqlc.arg(task_id))
  AND (CAST(sqlc.arg(before) AS INTEGER) = 0 OR seq < sqlc.arg(before))
ORDER BY seq DESC LIMIT sqlc.arg(lim);

-- name: ListActiveEmployeeExecutions :many
SELECT * FROM executions WHERE employee_id = ? AND status IN ('queued','running','blocked') ORDER BY created_at;

-- name: GetOpenBlockerForExecution :one
SELECT * FROM blockers WHERE execution_id = ? AND status = 'open' ORDER BY created_at DESC LIMIT 1;

-- name: ListExecutions :many
SELECT * FROM executions WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(conversation_id) AS TEXT) = '' OR conversation_id = sqlc.arg(conversation_id))
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR status = sqlc.arg(status))
ORDER BY created_at DESC LIMIT sqlc.arg(lim);
