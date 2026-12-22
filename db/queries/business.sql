-- name: CreateContextRecord :one
INSERT INTO context_records (id, workspace_id, project_id, kind, title, body, severity, author_type, author_id)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetContextRecord :one
SELECT * FROM context_records WHERE workspace_id = ? AND id = ?;

-- name: UpdateContextRecord :one
UPDATE context_records SET title = ?, body = ?, severity = ?, status = ?, current_revision = ?,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteContextRecord :execrows
DELETE FROM context_records WHERE workspace_id = ? AND id = ?;

-- name: ListContextRecords :many
SELECT * FROM context_records
WHERE workspace_id = sqlc.arg(workspace_id) AND project_id = sqlc.arg(project_id)
  AND (CAST(sqlc.arg(kind) AS TEXT) = '' OR kind = sqlc.arg(kind))
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR status = sqlc.arg(status))
ORDER BY updated_at DESC, id DESC LIMIT sqlc.arg(lim);

-- name: CreateContextRevision :one
INSERT INTO context_revisions (id, record_id, revision, title, body, status, author_type, author_id)
VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: ListContextRevisions :many
SELECT * FROM context_revisions WHERE record_id = ? ORDER BY revision DESC;

-- name: CreateEvidenceRef :one
INSERT INTO evidence_refs (id, record_id, kind, ref, excerpt) VALUES (?, ?, ?, ?, ?) RETURNING *;

-- name: ListEvidenceRefs :many
SELECT * FROM evidence_refs WHERE record_id = ? ORDER BY created_at;

-- name: CreateCheckpoint :one
INSERT INTO checkpoints (id, workspace_id, project_id, conversation_id, label, snapshot, created_by)
VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: ListCheckpoints :many
SELECT * FROM checkpoints WHERE workspace_id = ? AND project_id = ? ORDER BY created_at DESC LIMIT 50;

-- name: CreateStage :one
INSERT INTO crm_stages (id, workspace_id, name, position, kind) VALUES (?, ?, ?, ?, ?) RETURNING *;

-- name: ListStages :many
SELECT * FROM crm_stages WHERE workspace_id = ? ORDER BY position, name;

-- name: GetStage :one
SELECT * FROM crm_stages WHERE workspace_id = ? AND id = ?;

-- name: UpdateStage :one
UPDATE crm_stages SET name = ?, position = ?, kind = ? WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteStage :execrows
DELETE FROM crm_stages WHERE workspace_id = ? AND id = ?;

-- name: CountOpportunitiesInStage :one
SELECT COUNT(*) FROM crm_opportunities WHERE stage_id = ?;

-- name: CreateCompany :one
INSERT INTO crm_companies (id, workspace_id, name, domain, industry, notes) VALUES (?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetCompany :one
SELECT * FROM crm_companies WHERE workspace_id = ? AND id = ?;

-- name: UpdateCompany :one
UPDATE crm_companies SET name = ?, domain = ?, industry = ?, notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteCompany :execrows
DELETE FROM crm_companies WHERE workspace_id = ? AND id = ?;

-- name: ListCompanies :many
SELECT * FROM crm_companies WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR name LIKE '%' || sqlc.arg(q) || '%' OR domain LIKE '%' || sqlc.arg(q) || '%')
ORDER BY name LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountCompanies :one
SELECT COUNT(*) FROM crm_companies WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR name LIKE '%' || sqlc.arg(q) || '%' OR domain LIKE '%' || sqlc.arg(q) || '%');

-- name: CreateContact :one
INSERT INTO crm_contacts (id, workspace_id, company_id, name, email, phone, title, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetContact :one
SELECT * FROM crm_contacts WHERE workspace_id = ? AND id = ?;

-- name: UpdateContact :one
UPDATE crm_contacts SET company_id = ?, name = ?, email = ?, phone = ?, title = ?, notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteContact :execrows
DELETE FROM crm_contacts WHERE workspace_id = ? AND id = ?;

-- name: ListContacts :many
SELECT * FROM crm_contacts WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR name LIKE '%' || sqlc.arg(q) || '%' OR email LIKE '%' || sqlc.arg(q) || '%')
ORDER BY name LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountContacts :one
SELECT COUNT(*) FROM crm_contacts WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR name LIKE '%' || sqlc.arg(q) || '%' OR email LIKE '%' || sqlc.arg(q) || '%');

-- name: CreateOpportunity :one
INSERT INTO crm_opportunities (id, workspace_id, company_id, contact_id, stage_id, title, value_cents, currency, close_date, notes)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetOpportunity :one
SELECT * FROM crm_opportunities WHERE workspace_id = ? AND id = ?;

-- name: UpdateOpportunity :one
UPDATE crm_opportunities SET company_id = ?, contact_id = ?, stage_id = ?, title = ?, value_cents = ?, currency = ?, close_date = ?, notes = ?,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteOpportunity :execrows
DELETE FROM crm_opportunities WHERE workspace_id = ? AND id = ?;

-- name: ListOpportunities :many
SELECT * FROM crm_opportunities WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(stage_id) AS TEXT) = '' OR stage_id = sqlc.arg(stage_id))
ORDER BY updated_at DESC LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountOpportunities :one
SELECT COUNT(*) FROM crm_opportunities WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(stage_id) AS TEXT) = '' OR stage_id = sqlc.arg(stage_id));

-- name: CreateOpsRecord :one
INSERT INTO ops_records (id, workspace_id, kind, title, status, priority, owner_id, due_date, details, data)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetOpsRecord :one
SELECT * FROM ops_records WHERE workspace_id = ? AND id = ?;

-- name: UpdateOpsRecord :one
UPDATE ops_records SET kind = ?, title = ?, status = ?, priority = ?, owner_id = ?, due_date = ?, details = ?, data = ?,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE workspace_id = ? AND id = ? RETURNING *;

-- name: DeleteOpsRecord :execrows
DELETE FROM ops_records WHERE workspace_id = ? AND id = ?;

-- name: ListOpsRecords :many
SELECT * FROM ops_records WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(kind) AS TEXT) = '' OR kind = sqlc.arg(kind))
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR status = sqlc.arg(status))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR title LIKE '%' || sqlc.arg(q) || '%' OR details LIKE '%' || sqlc.arg(q) || '%')
ORDER BY updated_at DESC LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountOpsRecords :one
SELECT COUNT(*) FROM ops_records WHERE workspace_id = sqlc.arg(workspace_id)
  AND (CAST(sqlc.arg(kind) AS TEXT) = '' OR kind = sqlc.arg(kind))
  AND (CAST(sqlc.arg(status) AS TEXT) = '' OR status = sqlc.arg(status))
  AND (CAST(sqlc.arg(q) AS TEXT) = '' OR title LIKE '%' || sqlc.arg(q) || '%' OR details LIKE '%' || sqlc.arg(q) || '%');

-- name: CreateUsageEvent :one
INSERT INTO usage_events (id, workspace_id, employee_id, project_id, execution_id, provider, model, input_tokens, output_tokens, cost_micros, simulated, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: ListUsageEvents :many
SELECT * FROM usage_events WHERE workspace_id = sqlc.arg(workspace_id)
  AND created_at >= sqlc.arg(from_ts) AND created_at < sqlc.arg(to_ts)
  AND (CAST(sqlc.arg(employee_id) AS TEXT) = '' OR employee_id = sqlc.arg(employee_id))
  AND (CAST(sqlc.arg(project_id) AS TEXT) = '' OR project_id = sqlc.arg(project_id))
ORDER BY created_at DESC, id LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CountUsageEvents :one
SELECT COUNT(*) FROM usage_events WHERE workspace_id = sqlc.arg(workspace_id)
  AND created_at >= sqlc.arg(from_ts) AND created_at < sqlc.arg(to_ts)
  AND (CAST(sqlc.arg(employee_id) AS TEXT) = '' OR employee_id = sqlc.arg(employee_id))
  AND (CAST(sqlc.arg(project_id) AS TEXT) = '' OR project_id = sqlc.arg(project_id));

-- name: UsageByEmployee :many
SELECT employee_id AS grp, CAST(COUNT(*) AS INTEGER) AS events, CAST(COALESCE(SUM(input_tokens),0) AS INTEGER) AS input_tokens,
  CAST(COALESCE(SUM(output_tokens),0) AS INTEGER) AS output_tokens, CAST(COALESCE(SUM(cost_micros),0) AS INTEGER) AS cost_micros
FROM usage_events WHERE workspace_id = sqlc.arg(workspace_id) AND created_at >= sqlc.arg(from_ts) AND created_at < sqlc.arg(to_ts)
GROUP BY employee_id ORDER BY 5 DESC;

-- name: UsageByProvider :many
SELECT provider AS grp, CAST(COUNT(*) AS INTEGER) AS events, CAST(COALESCE(SUM(input_tokens),0) AS INTEGER) AS input_tokens,
  CAST(COALESCE(SUM(output_tokens),0) AS INTEGER) AS output_tokens, CAST(COALESCE(SUM(cost_micros),0) AS INTEGER) AS cost_micros
FROM usage_events WHERE workspace_id = sqlc.arg(workspace_id) AND created_at >= sqlc.arg(from_ts) AND created_at < sqlc.arg(to_ts)
GROUP BY provider ORDER BY 5 DESC;

-- name: UsageByModel :many
SELECT model AS grp, CAST(COUNT(*) AS INTEGER) AS events, CAST(COALESCE(SUM(input_tokens),0) AS INTEGER) AS input_tokens,
  CAST(COALESCE(SUM(output_tokens),0) AS INTEGER) AS output_tokens, CAST(COALESCE(SUM(cost_micros),0) AS INTEGER) AS cost_micros
FROM usage_events WHERE workspace_id = sqlc.arg(workspace_id) AND created_at >= sqlc.arg(from_ts) AND created_at < sqlc.arg(to_ts)
GROUP BY model ORDER BY 5 DESC;

-- name: UsageByProject :many
SELECT project_id AS grp, CAST(COUNT(*) AS INTEGER) AS events, CAST(COALESCE(SUM(input_tokens),0) AS INTEGER) AS input_tokens,
  CAST(COALESCE(SUM(output_tokens),0) AS INTEGER) AS output_tokens, CAST(COALESCE(SUM(cost_micros),0) AS INTEGER) AS cost_micros
FROM usage_events WHERE workspace_id = sqlc.arg(workspace_id) AND created_at >= sqlc.arg(from_ts) AND created_at < sqlc.arg(to_ts)
GROUP BY project_id ORDER BY 5 DESC;

-- name: UsageByDay :many
SELECT substr(created_at, 1, 10) AS grp, CAST(COUNT(*) AS INTEGER) AS events, CAST(COALESCE(SUM(input_tokens),0) AS INTEGER) AS input_tokens,
  CAST(COALESCE(SUM(output_tokens),0) AS INTEGER) AS output_tokens, CAST(COALESCE(SUM(cost_micros),0) AS INTEGER) AS cost_micros
FROM usage_events WHERE workspace_id = sqlc.arg(workspace_id) AND created_at >= sqlc.arg(from_ts) AND created_at < sqlc.arg(to_ts)
GROUP BY 1 ORDER BY 1;
