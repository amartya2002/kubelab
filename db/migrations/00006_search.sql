-- +goose Up
-- Global search: one FTS5 index over projects, conversations, employees, teams, tasks and artifacts,
-- kept in sync by triggers. Temporary conversations are never indexed.

CREATE VIRTUAL TABLE search_index USING fts5(
  title, body,
  kind UNINDEXED, ref_id UNINDEXED, workspace_id UNINDEXED, project_id UNINDEXED,
  tokenize = 'unicode61 remove_diacritics 2'
);

INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id)
  SELECT name, description, 'project', id, workspace_id, id FROM projects WHERE archived_at IS NULL;
INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id)
  SELECT title, '', 'conversation', id, workspace_id, project_id FROM conversations WHERE kind != 'temporary' AND archived_at IS NULL;
INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id)
  SELECT name, role || ' ' || bio || ' ' || responsibilities, 'employee', id, workspace_id, '' FROM employees WHERE archived_at IS NULL;
INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id)
  SELECT name, description || ' ' || responsibilities, 'team', id, workspace_id, '' FROM teams;
INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id)
  SELECT title, description, 'task', id, workspace_id, project_id FROM tasks;
INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id)
  SELECT name, content, 'artifact', id, workspace_id, project_id FROM artifacts;

-- +goose StatementBegin
CREATE TRIGGER search_projects_ai AFTER INSERT ON projects BEGIN
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) VALUES (NEW.name, NEW.description, 'project', NEW.id, NEW.workspace_id, NEW.id);
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_projects_au AFTER UPDATE ON projects BEGIN
  DELETE FROM search_index WHERE kind = 'project' AND ref_id = OLD.id;
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) SELECT NEW.name, NEW.description, 'project', NEW.id, NEW.workspace_id, NEW.id WHERE NEW.archived_at IS NULL;
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_projects_ad AFTER DELETE ON projects BEGIN
  DELETE FROM search_index WHERE kind = 'project' AND ref_id = OLD.id;
END;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE TRIGGER search_conversations_ai AFTER INSERT ON conversations WHEN NEW.kind != 'temporary' BEGIN
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) VALUES (NEW.title, '', 'conversation', NEW.id, NEW.workspace_id, NEW.project_id);
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_conversations_au AFTER UPDATE OF title, kind, archived_at ON conversations BEGIN
  DELETE FROM search_index WHERE kind = 'conversation' AND ref_id = OLD.id;
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) SELECT NEW.title, '', 'conversation', NEW.id, NEW.workspace_id, NEW.project_id WHERE NEW.kind != 'temporary' AND NEW.archived_at IS NULL;
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_conversations_ad AFTER DELETE ON conversations BEGIN
  DELETE FROM search_index WHERE kind = 'conversation' AND ref_id = OLD.id;
END;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE TRIGGER search_employees_ai AFTER INSERT ON employees BEGIN
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) VALUES (NEW.name, NEW.role || ' ' || NEW.bio || ' ' || NEW.responsibilities, 'employee', NEW.id, NEW.workspace_id, '');
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_employees_au AFTER UPDATE OF name, role, bio, responsibilities, archived_at ON employees BEGIN
  DELETE FROM search_index WHERE kind = 'employee' AND ref_id = OLD.id;
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) SELECT NEW.name, NEW.role || ' ' || NEW.bio || ' ' || NEW.responsibilities, 'employee', NEW.id, NEW.workspace_id, '' WHERE NEW.archived_at IS NULL;
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_employees_ad AFTER DELETE ON employees BEGIN
  DELETE FROM search_index WHERE kind = 'employee' AND ref_id = OLD.id;
END;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE TRIGGER search_teams_ai AFTER INSERT ON teams BEGIN
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) VALUES (NEW.name, NEW.description || ' ' || NEW.responsibilities, 'team', NEW.id, NEW.workspace_id, '');
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_teams_au AFTER UPDATE OF name, description, responsibilities ON teams BEGIN
  DELETE FROM search_index WHERE kind = 'team' AND ref_id = OLD.id;
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) VALUES (NEW.name, NEW.description || ' ' || NEW.responsibilities, 'team', NEW.id, NEW.workspace_id, '');
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_teams_ad AFTER DELETE ON teams BEGIN
  DELETE FROM search_index WHERE kind = 'team' AND ref_id = OLD.id;
END;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE TRIGGER search_tasks_ai AFTER INSERT ON tasks BEGIN
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) VALUES (NEW.title, NEW.description, 'task', NEW.id, NEW.workspace_id, NEW.project_id);
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_tasks_au AFTER UPDATE OF title, description ON tasks BEGIN
  DELETE FROM search_index WHERE kind = 'task' AND ref_id = OLD.id;
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) VALUES (NEW.title, NEW.description, 'task', NEW.id, NEW.workspace_id, NEW.project_id);
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_tasks_ad AFTER DELETE ON tasks BEGIN
  DELETE FROM search_index WHERE kind = 'task' AND ref_id = OLD.id;
END;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE TRIGGER search_artifacts_ai AFTER INSERT ON artifacts BEGIN
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) VALUES (NEW.name, NEW.content, 'artifact', NEW.id, NEW.workspace_id, NEW.project_id);
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_artifacts_au AFTER UPDATE OF name, content ON artifacts BEGIN
  DELETE FROM search_index WHERE kind = 'artifact' AND ref_id = OLD.id;
  INSERT INTO search_index (title, body, kind, ref_id, workspace_id, project_id) VALUES (NEW.name, NEW.content, 'artifact', NEW.id, NEW.workspace_id, NEW.project_id);
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER search_artifacts_ad AFTER DELETE ON artifacts BEGIN
  DELETE FROM search_index WHERE kind = 'artifact' AND ref_id = OLD.id;
END;
-- +goose StatementEnd

-- +goose Down
DROP TABLE search_index;
