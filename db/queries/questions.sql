-- name: CreateQuestion :one
INSERT INTO questions (
  id, workspace_id, package_id, version, title, question_type, difficulty, description,
  tags, collections, estimated_minutes, points, status, package, package_hash, created_by
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetQuestion :one
SELECT * FROM questions WHERE workspace_id = ? AND id = ?;

-- name: GetQuestionByPackageVersion :one
SELECT * FROM questions WHERE workspace_id = ? AND package_id = ? AND version = ?;

-- name: UpdateStarterQuestionDraft :one
UPDATE questions
SET version = ?, title = ?, question_type = ?, difficulty = ?, description = ?,
    tags = ?, collections = ?, estimated_minutes = ?, points = ?, package = ?, package_hash = ?,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? AND status = 'draft'
RETURNING *;

-- name: ListQuestions :many
SELECT * FROM questions
WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR status = sqlc.arg(status))
  AND (CAST(sqlc.arg(difficulty) AS TEXT) = '' OR difficulty = sqlc.arg(difficulty))
  AND (CAST(sqlc.arg(question_type) AS TEXT) = '' OR question_type = sqlc.arg(question_type))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR title LIKE '%' || sqlc.arg(q) || '%' OR description LIKE '%' || sqlc.arg(q) || '%')
ORDER BY updated_at DESC, id DESC
LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountQuestions :one
SELECT COUNT(*) FROM questions
WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR status = sqlc.arg(status))
  AND (CAST(sqlc.arg(difficulty) AS TEXT) = '' OR difficulty = sqlc.arg(difficulty))
  AND (CAST(sqlc.arg(question_type) AS TEXT) = '' OR question_type = sqlc.arg(question_type))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR title LIKE '%' || sqlc.arg(q) || '%' OR description LIKE '%' || sqlc.arg(q) || '%');

-- name: SetQuestionStatus :one
UPDATE questions
SET status = ?, published_at = CASE WHEN ? = 'published' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE published_at END,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ?
RETURNING *;
