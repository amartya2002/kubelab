-- name: CreateAgentAction :one
INSERT INTO agent_actions (id, workspace_id, employee_id, execution_id, conversation_id, action, args, status, message)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: ListAgentActions :many
SELECT * FROM agent_actions WHERE workspace_id = sqlc.arg(workspace_id) ORDER BY id DESC LIMIT sqlc.arg(lim);
