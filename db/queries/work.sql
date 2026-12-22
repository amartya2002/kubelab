-- name: CreateProject :one
INSERT INTO projects (id, workspace_id, name, description, status, directory, color, kind, provider, model, effort, created_by, parent_id)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetProject :one
SELECT * FROM projects WHERE workspace_id = ? AND id = ?;

-- name: UpdateProject :one
UPDATE projects SET name = ?, description = ?, status = ?, directory = ?, color = ?, kind = ?, provider = ?, model = ?, effort = ?, parent_id = ?,
  archived_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteProject :execrows
DELETE FROM projects WHERE workspace_id = ? AND id = ?;

-- name: ListProjects :many
SELECT p.*,
  CAST((SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS INTEGER) AS task_total,
  CAST((SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') AS INTEGER) AS task_done,
  CAST((SELECT COUNT(*) FROM conversations c WHERE c.project_id = p.id AND c.archived_at IS NULL) AS INTEGER) AS conversation_count,
  CAST((SELECT COUNT(*) FROM employees e WHERE e.archived_at IS NULL AND (
      e.id IN (SELECT pe.employee_id FROM project_employees pe WHERE pe.project_id = p.id)
      OR e.id IN (SELECT tm.employee_id FROM project_teams pt JOIN team_members tm ON tm.team_id = pt.team_id WHERE pt.project_id = p.id))) AS INTEGER) AS employee_count
FROM projects p
WHERE p.workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(include_archived) AS INTEGER) = 1 OR p.archived_at IS NULL)
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR p.status = sqlc.arg(status))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR p.name LIKE '%' || sqlc.arg(q) || '%' OR p.description LIKE '%' || sqlc.arg(q) || '%')
ORDER BY p.updated_at DESC, p.id
LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountProjects :one
SELECT COUNT(*) FROM projects p
WHERE p.workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(include_archived) AS INTEGER) = 1 OR p.archived_at IS NULL)
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR p.status = sqlc.arg(status))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR p.name LIKE '%' || sqlc.arg(q) || '%' OR p.description LIKE '%' || sqlc.arg(q) || '%');

-- name: ListProjectEmployees :many
SELECT e.* FROM employees e
WHERE e.workspace_id = sqlc.arg(workspace_id) AND e.archived_at IS NULL AND (
  e.id IN (SELECT pe.employee_id FROM project_employees pe WHERE pe.project_id = sqlc.arg(project_id))
  OR e.id IN (SELECT tm.employee_id FROM project_teams pt JOIN team_members tm ON tm.team_id = pt.team_id WHERE pt.project_id = sqlc.arg(project_id)))
ORDER BY e.name;

-- name: ListProjectDirectEmployeeIDs :many
SELECT employee_id FROM project_employees WHERE project_id = ?;

-- name: ListProjectTeams :many
SELECT t.* FROM teams t JOIN project_teams pt ON pt.team_id = t.id WHERE pt.project_id = ? ORDER BY t.name;

-- name: ClearProjectEmployees :exec
DELETE FROM project_employees WHERE project_id = ?;

-- name: AddProjectEmployee :exec
INSERT OR IGNORE INTO project_employees (project_id, employee_id) VALUES (?, ?);

-- name: ClearProjectTeams :exec
DELETE FROM project_teams WHERE project_id = ?;

-- name: AddProjectTeam :exec
INSERT OR IGNORE INTO project_teams (project_id, team_id) VALUES (?, ?);

-- name: CreateTeam :one
INSERT INTO teams (id, workspace_id, name, description, responsibilities, parent_id) VALUES (?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetTeam :one
SELECT * FROM teams WHERE workspace_id = ? AND id = ?;

-- name: UpdateTeam :one
UPDATE teams SET name = ?, description = ?, responsibilities = ?, parent_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteTeam :execrows
DELETE FROM teams WHERE workspace_id = ? AND id = ?;

-- name: ListTeams :many
SELECT t.*,
  CAST((SELECT COUNT(*) FROM team_members tm JOIN employees e ON e.id = tm.employee_id WHERE tm.team_id = t.id AND e.archived_at IS NULL) AS INTEGER) AS member_count,
  CAST((SELECT COUNT(*) FROM project_teams pt WHERE pt.team_id = t.id) AS INTEGER) AS project_count,
  CAST((SELECT COUNT(*) FROM tasks k JOIN team_members tm ON tm.employee_id = k.assignee_id WHERE tm.team_id = t.id AND k.status IN ('todo','in_progress','blocked','in_review')) AS INTEGER) AS open_task_count
FROM teams t WHERE t.workspace_id = ? ORDER BY t.name;

-- name: ListTeamMembers :many
SELECT e.* FROM employees e JOIN team_members tm ON tm.employee_id = e.id WHERE tm.team_id = ? AND e.archived_at IS NULL ORDER BY e.name;

-- name: ListTeamProjects :many
SELECT p.* FROM projects p JOIN project_teams pt ON pt.project_id = p.id WHERE pt.team_id = ? ORDER BY p.name;

-- name: ClearTeamMembers :exec
DELETE FROM team_members WHERE team_id = ?;

-- name: AddTeamMember :exec
INSERT OR IGNORE INTO team_members (team_id, employee_id) VALUES (?, ?);

-- name: CreateEmployee :one
INSERT INTO employees (id, workspace_id, name, role, bio, responsibilities, instructions, can_edit_files, avatar_color)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetEmployee :one
SELECT * FROM employees WHERE workspace_id = ? AND id = ?;

-- name: UpdateEmployee :one
UPDATE employees SET name = ?, role = ?, bio = ?, responsibilities = ?, instructions = ?, can_edit_files = ?, avatar_color = ?, archived_at = ?,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: SetEmployeeStatus :one
UPDATE employees SET status = ?, current_task_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE id = ? RETURNING *;

-- name: DeleteEmployee :execrows
DELETE FROM employees WHERE workspace_id = ? AND id = ?;

-- name: ListEmployees :many
SELECT * FROM employees
WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(include_archived) AS INTEGER) = 1 OR archived_at IS NULL)
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR name LIKE '%' || sqlc.arg(q) || '%' OR role LIKE '%' || sqlc.arg(q) || '%')
ORDER BY name;

-- name: ListEmployeesByIDs :many
SELECT * FROM employees WHERE workspace_id = sqlc.arg(workspace_id) AND id IN (sqlc.slice(ids)) ORDER BY name;

-- name: ListEmployeeTeams :many
SELECT t.* FROM teams t JOIN team_members tm ON tm.team_id = t.id WHERE tm.employee_id = ? ORDER BY t.name;

-- name: ListEmployeeProjects :many
SELECT p.* FROM projects p
WHERE p.workspace_id = sqlc.arg(workspace_id) AND p.archived_at IS NULL AND (
  p.id IN (SELECT pe.project_id FROM project_employees pe WHERE pe.employee_id = sqlc.arg(employee_id))
  OR p.id IN (SELECT pt.project_id FROM project_teams pt JOIN team_members tm ON tm.team_id = pt.team_id WHERE tm.employee_id = sqlc.arg(employee_id)))
ORDER BY p.name;

-- name: ListWorkingEmployees :many
SELECT * FROM employees WHERE workspace_id = ? AND archived_at IS NULL AND status IN ('working','blocked','failed') ORDER BY name;

-- name: ResetEmployeeStatuses :exec
UPDATE employees SET status = 'idle', current_task_id = NULL WHERE status IN ('working','blocked','failed');

-- name: CreateTask :one
INSERT INTO tasks (id, workspace_id, project_id, conversation_id, title, description, status, priority, assignee_id, source, blocker, due_date, created_by)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetTask :one
SELECT * FROM tasks WHERE workspace_id = ? AND id = ?;

-- name: UpdateTask :one
UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, assignee_id = ?, blocker = ?, due_date = ?,
  completed_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteTask :execrows
DELETE FROM tasks WHERE workspace_id = ? AND id = ?;

-- name: ListTasks :many
SELECT t.*, p.name AS project_name FROM tasks t JOIN projects p ON p.id = t.project_id
WHERE t.workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(project_id) AS TEXT) = '' OR t.project_id = sqlc.arg(project_id))
  AND (CAST(sqlc.arg(assignee_id) AS TEXT) = '' OR t.assignee_id = sqlc.arg(assignee_id))
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR t.status = sqlc.arg(status))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR t.title LIKE '%' || sqlc.arg(q) || '%' OR t.description LIKE '%' || sqlc.arg(q) || '%')
ORDER BY t.updated_at DESC, t.id
LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountTasks :one
SELECT COUNT(*) FROM tasks t
WHERE t.workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(project_id) AS TEXT) = '' OR t.project_id = sqlc.arg(project_id))
  AND (CAST(sqlc.arg(assignee_id) AS TEXT) = '' OR t.assignee_id = sqlc.arg(assignee_id))
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR t.status = sqlc.arg(status))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR t.title LIKE '%' || sqlc.arg(q) || '%' OR t.description LIKE '%' || sqlc.arg(q) || '%');

-- name: ClearTaskDependencies :exec
DELETE FROM task_dependencies WHERE task_id = ?;

-- name: AddTaskDependency :exec
INSERT OR IGNORE INTO task_dependencies (task_id, depends_on_task_id) VALUES (?, ?);

-- name: ListTaskDependencies :many
SELECT t.* FROM tasks t JOIN task_dependencies d ON d.depends_on_task_id = t.id WHERE d.task_id = ? ORDER BY t.created_at;

-- name: ListTaskDependents :many
SELECT t.* FROM tasks t JOIN task_dependencies d ON d.task_id = t.id WHERE d.depends_on_task_id = ? ORDER BY t.created_at;

-- name: ListAllDependencyEdges :many
SELECT d.task_id, d.depends_on_task_id FROM task_dependencies d JOIN tasks t ON t.id = d.task_id WHERE t.workspace_id = ?;

-- name: ListProjectTaskStats :many
SELECT status, CAST(COUNT(*) AS INTEGER) AS total FROM tasks WHERE workspace_id = ? GROUP BY status;

-- name: ListAttentionTasks :many
SELECT t.*, p.name AS project_name FROM tasks t JOIN projects p ON p.id = t.project_id
WHERE t.workspace_id = ? AND t.status IN ('blocked','failed','in_review') ORDER BY t.updated_at DESC LIMIT 20;

-- name: FailInterruptedTasks :exec
UPDATE tasks SET status = 'failed', blocker = 'Relay restarted while this task was in progress.',
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE source IN ('execution','handoff') AND status IN ('in_progress','blocked','in_review');

-- name: RemoveTeamMember :exec
DELETE FROM team_members WHERE team_id = ? AND employee_id = ?;

-- name: RemoveProjectEmployee :exec
DELETE FROM project_employees WHERE project_id = ? AND employee_id = ?;

-- name: ListTaskExecutions :many
SELECT * FROM executions WHERE task_id = ? ORDER BY created_at;

-- name: ListProjectConversationsBrief :many
SELECT id, title FROM conversations WHERE project_id = ? AND archived_at IS NULL ORDER BY last_message_at DESC LIMIT 100;

-- name: RemoveProjectTeam :execrows
DELETE FROM project_teams WHERE project_id = ? AND team_id = ?;
