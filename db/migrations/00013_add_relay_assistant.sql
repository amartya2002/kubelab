-- +goose Up
-- Backfill the default assistant for normal workspaces created before workspace bootstrap added it.
INSERT INTO employees (id, workspace_id, name, role, bio, responsibilities, instructions, can_edit_files, avatar_color)
SELECT
  'emp_' || lower(hex(randomblob(12))),
  w.id,
  'Relay Assistant',
  'Workspace assistant',
  'Helps set up the workspace.',
  'Create teams, employees, projects and tasks, and create or delete files and folders when asked.',
  'Manage this workspace for the owner. Use Relay actions to create teams and employees as asked, then say what you created.',
  1,
  '#6366f1'
FROM workspaces w
WHERE w.is_demo = 0
  AND NOT EXISTS (
    SELECT 1 FROM employees e
    WHERE e.workspace_id = w.id AND e.name = 'Relay Assistant'
  );

-- +goose Down
-- Data backfill is intentionally not reversed: an owner may have configured the assistant after migration.
