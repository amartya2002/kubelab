-- name: GetLearningProgress :one
SELECT * FROM learning_progress
WHERE workspace_id = ? AND user_id = ? AND item_kind = ? AND item_id = ?;

-- name: UpsertLearningProgress :one
INSERT INTO learning_progress (workspace_id, user_id, item_kind, item_id, completed, bookmarked, best_score, completed_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (workspace_id, user_id, item_kind, item_id) DO UPDATE SET
  completed = excluded.completed,
  bookmarked = excluded.bookmarked,
  best_score = excluded.best_score,
  completed_at = excluded.completed_at,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
RETURNING *;

-- name: ListLearningProgress :many
SELECT * FROM learning_progress
WHERE workspace_id = ? AND user_id = ?
ORDER BY updated_at DESC;

-- name: HasLearningAward :one
SELECT COUNT(*) FROM learning_events
WHERE workspace_id = ? AND user_id = ? AND item_kind = ? AND item_id = ? AND action = ? AND xp > 0;

-- name: CreateLearningEvent :exec
INSERT INTO learning_events (id, workspace_id, user_id, item_kind, item_id, action, xp)
VALUES (?, ?, ?, ?, ?, ?, ?);

-- name: SumLearningXP :one
SELECT CAST(COALESCE(SUM(xp), 0) AS INTEGER) FROM learning_events
WHERE workspace_id = ? AND user_id = ?;

-- name: ListLearningDays :many
SELECT substr(created_at, 1, 10) AS day, CAST(SUM(xp) AS INTEGER) AS xp, COUNT(*) AS actions
FROM learning_events
WHERE workspace_id = ? AND user_id = ?
GROUP BY day
ORDER BY day DESC
LIMIT 400;

-- name: ListRecentLearningEvents :many
SELECT * FROM learning_events
WHERE workspace_id = ? AND user_id = ?
ORDER BY created_at DESC
LIMIT 20;
