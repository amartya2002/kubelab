package api

import (
	"database/sql"
	"encoding/json"
	"errors"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	questionpkg "github.com/psylog/relay/internal/questions"
	"github.com/psylog/relay/internal/store"
)

// mountQuestions provides the first content-engine API. Imported packages are stored as drafts;
// neither setup instructions nor scripts are executed by this endpoint.
func (s *Server) mountQuestions(r chi.Router) {
	r.Get("/questions/schema", s.get(s.getQuestionSchema))
	r.Get("/questions", s.get(s.listQuestions))
	r.Post("/questions/validate", s.act(s.validateQuestion))
	r.Post("/questions/import", s.post(s.importQuestion))
	r.Post("/questions/starter-pack", s.post(s.importStarterPack))
	r.Get("/questions/{id}", s.get(s.getQuestion))
}

// importStarterPack adds the bundled reference scenarios to a workspace atomically. Repeated
// imports are idempotent when an existing package version has identical canonical content.
func (s *Server) importStarterPack(c *Ctx) (any, error) {
	packages, err := questionpkg.StarterPackages()
	if err != nil {
		return nil, err
	}
	created := make([]string, 0, len(packages))
	existing := make([]string, 0, len(packages))
	updated := make([]string, 0, len(packages))
	err = s.Bus.Tx(c.R.Context(), func(tx *events.Tx) error {
		for _, pkg := range packages {
			current, lookupErr := tx.Q.GetQuestionByPackageVersion(c.R.Context(), store.GetQuestionByPackageVersionParams{WorkspaceID: c.WID(), PackageID: pkg.ID, Version: pkg.Version})
			if lookupErr == nil {
				if current.PackageHash != pkg.Hash() {
					if current.Status != "draft" {
						return apperr.Conflict("Starter package " + pkg.ID + " has changed but the existing question is not a draft.")
					}
					_, updateErr := tx.Q.UpdateStarterQuestionDraft(c.R.Context(), store.UpdateStarterQuestionDraftParams{
						Version: pkg.Version, Title: pkg.Title, QuestionType: pkg.Type, Difficulty: pkg.Difficulty, Description: pkg.Description,
						Tags: jsonx.Of(questionpkg.SortedStrings(pkg.Tags)), Collections: jsonx.Of(questionpkg.SortedStrings(pkg.Collections)),
						EstimatedMinutes: pkg.EstimatedMinutes, Points: pkg.Points, Package: jsonx.JSON(pkg.Raw), PackageHash: pkg.Hash(),
						WorkspaceID: c.WID(), ID: current.ID,
					})
					if updateErr != nil {
						return updateErr
					}
					updated = append(updated, pkg.ID)
					continue
				}
				existing = append(existing, pkg.ID)
				continue
			}
			if !errors.Is(lookupErr, sql.ErrNoRows) {
				return lookupErr
			}
			question, createErr := tx.Q.CreateQuestion(c.R.Context(), store.CreateQuestionParams{
				ID: ids.New("qst"), WorkspaceID: c.WID(), PackageID: pkg.ID, Version: pkg.Version,
				Title: pkg.Title, QuestionType: pkg.Type, Difficulty: pkg.Difficulty, Description: pkg.Description,
				Tags: jsonx.Of(questionpkg.SortedStrings(pkg.Tags)), Collections: jsonx.Of(questionpkg.SortedStrings(pkg.Collections)),
				EstimatedMinutes: pkg.EstimatedMinutes, Points: pkg.Points, Status: "draft", Package: jsonx.JSON(pkg.Raw),
				PackageHash: pkg.Hash(), CreatedBy: c.P.User.ID,
			})
			if createErr != nil {
				return createErr
			}
			if _, createErr = tx.Emit(events.New{WorkspaceID: c.WID(), Type: "question.imported", ActorType: "user", ActorID: c.P.User.ID, Summary: "Imported starter question draft: " + question.Title, Activity: true, Payload: map[string]any{"questionId": question.ID, "packageId": question.PackageID, "version": question.Version}}); createErr != nil {
				return createErr
			}
			created = append(created, pkg.ID)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return map[string]any{"imported": created, "updated": updated, "alreadyPresent": existing, "count": len(packages), "contentStatus": "draft-unverified"}, nil
}

func (s *Server) getQuestionSchema(_ *Ctx) (any, error) {
	return json.RawMessage(questionpkg.Schema), nil
}

// validateQuestion runs the same common-field and semantic validation as import without
// writing a question row or executing any package content.
func (s *Server) validateQuestion(c *Ctx) (any, error) {
	var body struct {
		Package json.RawMessage `json:"package" validate:"required"`
	}
	if err := c.Bind(&body); err != nil {
		return nil, err
	}
	pkg, err := questionpkg.ParseJSON(body.Package)
	if err != nil {
		return nil, apperr.Field("package", err.Error())
	}
	return map[string]any{"valid": true, "id": pkg.ID, "version": pkg.Version, "title": pkg.Title, "schemaVersion": pkg.SchemaVersion}, nil
}

func (s *Server) listQuestions(c *Ctx) (any, error) {
	limit, offset := c.Page()
	status := c.Query("status")
	if status != "" && status != "draft" && status != "published" && status != "archived" {
		return nil, apperr.Field("status", "must be draft, published, or archived")
	}
	params := store.ListQuestionsParams{
		WorkspaceID: c.WID(), Status: status, Difficulty: c.Query("difficulty"),
		QuestionType: c.Query("type"), Q: c.Query("q"), Lim: limit, Off: offset,
	}
	items, err := c.Q().ListQuestions(c.R.Context(), params)
	if err != nil {
		return nil, err
	}
	total, err := c.Q().CountQuestions(c.R.Context(), store.CountQuestionsParams{
		WorkspaceID: params.WorkspaceID, Status: params.Status, Difficulty: params.Difficulty, QuestionType: params.QuestionType, Q: params.Q,
	})
	if err != nil {
		return nil, err
	}
	return map[string]any{"items": items, "total": total, "limit": limit, "offset": offset}, nil
}

func (s *Server) getQuestion(c *Ctx) (any, error) {
	item, err := c.Q().GetQuestion(c.R.Context(), store.GetQuestionParams{WorkspaceID: c.WID(), ID: c.Param("id")})
	if err != nil {
		return nil, notFoundIf(err, "Question")
	}
	return map[string]any{"question": item}, nil
}

func (s *Server) importQuestion(c *Ctx) (any, error) {
	var body struct {
		Package json.RawMessage `json:"package" validate:"required"`
	}
	if err := c.Bind(&body); err != nil {
		return nil, err
	}
	pkg, err := questionpkg.ParseJSON(body.Package)
	if err != nil {
		return nil, apperr.Field("package", err.Error())
	}
	var out store.Question
	err = s.Bus.Tx(c.R.Context(), func(tx *events.Tx) error {
		var createErr error
		out, createErr = tx.Q.CreateQuestion(c.R.Context(), store.CreateQuestionParams{
			ID: ids.New("qst"), WorkspaceID: c.WID(), PackageID: pkg.ID, Version: pkg.Version,
			Title: pkg.Title, QuestionType: pkg.Type, Difficulty: pkg.Difficulty, Description: pkg.Description,
			Tags: jsonx.Of(questionpkg.SortedStrings(pkg.Tags)), Collections: jsonx.Of(questionpkg.SortedStrings(pkg.Collections)),
			EstimatedMinutes: pkg.EstimatedMinutes, Points: pkg.Points, Status: "draft", Package: jsonx.JSON(pkg.Raw),
			PackageHash: pkg.Hash(), CreatedBy: c.P.User.ID,
		})
		if createErr != nil {
			return createErr
		}
		_, createErr = tx.Emit(events.New{
			WorkspaceID: c.WID(), Type: "question.imported", ActorType: "user", ActorID: c.P.User.ID,
			Summary: "Imported question draft: " + out.Title, Activity: true,
			Payload: map[string]any{"questionId": out.ID, "packageId": out.PackageID, "version": out.Version},
		})
		return createErr
	})
	if err != nil {
		return nil, err
	}
	return created{map[string]any{"question": out}}, nil
}
