-- name: UpdateTaskExtras :one
UPDATE tasks SET start_date = ?, estimate_minutes = ?, parent_id = ?, recurrence = ?, position = ?,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: ListSubtasks :many
SELECT * FROM tasks WHERE parent_id = ? ORDER BY position, created_at;

-- name: ListProjectLabels :many
SELECT * FROM task_labels WHERE project_id = ? ORDER BY name;

-- name: GetLabel :one
SELECT * FROM task_labels WHERE workspace_id = ? AND id = ?;

-- name: CreateLabel :one
INSERT INTO task_labels (id, workspace_id, project_id, name, color) VALUES (?, ?, ?, ?, ?) RETURNING *;

-- name: UpdateLabel :one
UPDATE task_labels SET name = ?, color = ? WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteLabel :execrows
DELETE FROM task_labels WHERE workspace_id = ? AND id = ?;

-- name: ClearTaskLabels :exec
DELETE FROM task_label_links WHERE task_id = ?;

-- name: AddTaskLabel :exec
INSERT OR IGNORE INTO task_label_links (task_id, label_id) VALUES (?, ?);

-- name: ListTaskLabels :many
SELECT l.* FROM task_labels l JOIN task_label_links k ON k.label_id = l.id WHERE k.task_id = ? ORDER BY l.name;

-- name: ListTaskComments :many
SELECT * FROM task_comments WHERE task_id = ? ORDER BY created_at, id;

-- name: GetTaskComment :one
SELECT * FROM task_comments WHERE workspace_id = ? AND id = ?;

-- name: CreateTaskComment :one
INSERT INTO task_comments (id, workspace_id, task_id, author_id, author_name, body) VALUES (?, ?, ?, ?, ?, ?) RETURNING *;

-- name: DeleteTaskComment :execrows
DELETE FROM task_comments WHERE workspace_id = ? AND id = ?;

-- name: ListChecklist :many
SELECT * FROM task_checklist WHERE task_id = ? ORDER BY position, id;

-- name: GetChecklistItem :one
SELECT c.* FROM task_checklist c JOIN tasks t ON t.id = c.task_id WHERE t.workspace_id = ? AND c.id = ?;

-- name: CreateChecklistItem :one
INSERT INTO task_checklist (id, task_id, text, position)
VALUES (?, ?, ?, (SELECT COALESCE(MAX(x.position), 0) + 1 FROM task_checklist x WHERE x.task_id = ?)) RETURNING *;

-- name: UpdateChecklistItem :one
UPDATE task_checklist SET text = ?, done = ? WHERE id = ? RETURNING *;

-- name: DeleteChecklistItem :execrows
DELETE FROM task_checklist WHERE id = ?;

-- name: ListBoardViews :many
SELECT * FROM board_views WHERE board_id = ? ORDER BY position, created_at;

-- name: GetBoardView :one
SELECT * FROM board_views WHERE workspace_id = ? AND id = ?;

-- name: CreateBoardView :one
INSERT INTO board_views (id, workspace_id, board_id, name, type, config, shared, owner_id, position)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(x.position), 0) + 1 FROM board_views x WHERE x.board_id = ?)) RETURNING *;

-- name: UpdateBoardView :one
UPDATE board_views SET name = ?, config = ?, shared = ? WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteBoardView :execrows
DELETE FROM board_views WHERE workspace_id = ? AND id = ?;

-- name: ListBoards :many
SELECT * FROM boards WHERE workspace_id = ? ORDER BY created_at, id;

-- name: GetBoard :one
SELECT * FROM boards WHERE workspace_id = ? AND id = ?;

-- name: CreateBoard :one
INSERT INTO boards (id, workspace_id, name, key, description, color, project_ids, label_names, created_by)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: UpdateBoard :one
UPDATE boards SET name = ?, key = ?, description = ?, color = ?, project_ids = ?, label_names = ?,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteBoard :execrows
DELETE FROM boards WHERE workspace_id = ? AND id = ?;

-- name: ListTasksInProjects :many
SELECT t.*, p.name AS project_name FROM tasks t JOIN projects p ON p.id = t.project_id
WHERE t.workspace_id = sqlc.arg(workspace_id) AND t.project_id IN (sqlc.slice('project_ids'))
ORDER BY t.created_at, t.id;

-- name: ListLabelsInProjects :many
SELECT * FROM task_labels WHERE project_id IN (sqlc.slice('project_ids')) ORDER BY name;

-- name: ListLabelLinksInProjects :many
SELECT k.task_id, k.label_id FROM task_label_links k JOIN tasks t ON t.id = k.task_id WHERE t.project_id IN (sqlc.slice('project_ids'));

-- name: TaskCountsInProjects :many
SELECT t.id AS task_id,
  CAST((SELECT COUNT(*) FROM tasks s WHERE s.parent_id = t.id) AS INTEGER) AS subtasks,
  CAST((SELECT COUNT(*) FROM tasks s WHERE s.parent_id = t.id AND s.status = 'done') AS INTEGER) AS subtasks_done,
  CAST((SELECT COUNT(*) FROM task_checklist c WHERE c.task_id = t.id) AS INTEGER) AS checklist,
  CAST((SELECT COUNT(*) FROM task_checklist c WHERE c.task_id = t.id AND c.done = 1) AS INTEGER) AS checklist_done,
  CAST((SELECT COUNT(*) FROM task_comments m WHERE m.task_id = t.id) AS INTEGER) AS comments
FROM tasks t WHERE t.workspace_id = sqlc.arg(workspace_id) AND t.project_id IN (sqlc.slice('project_ids'));
