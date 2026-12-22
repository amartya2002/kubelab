package api

import (
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/ctxengine"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/jsonx"
	"github.com/psylog/relay/internal/store"
)

// context ----------------------------------------------------------------------------------------

func (s *Server) mountContext(r chi.Router) {
	repo := func(c *Ctx) *ctxengine.SQLite { return ctxengine.New(c.Q()) }
	r.Get("/projects/{id}/context", s.get(func(c *Ctx) (any, error) {
		recs, err := repo(c).List(c.R.Context(), ctxengine.Filter{WorkspaceID: c.WID(), ProjectID: c.Param("id"), Kind: ctxengine.Kind(c.Query("kind")), Status: c.Query("status"), Limit: 200})
		return map[string]any{"items": recs}, err
	}))
	r.Post("/projects/{id}/context", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Kind     string `json:"kind" validate:"required,oneof=note decision finding"`
			Title    string `json:"title" validate:"required,min=1,max=200"`
			Body     string `json:"body" validate:"max=10000"`
			Severity string `json:"severity" validate:"omitempty,oneof=info low medium high"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		p, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Project")
		}
		var rec ctxengine.Record
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			rec, err = ctxengine.New(tx.Q).Create(c.R.Context(), ctxengine.NewRecord{WorkspaceID: c.WID(), ProjectID: p.ID, Kind: ctxengine.Kind(b.Kind), Title: b.Title,
				Body: b.Body, Severity: b.Severity, AuthorType: "user", AuthorID: c.P.User.ID})
			if err != nil {
				return err
			}
			typ := "context.note_added"
			if rec.Kind == ctxengine.KindDecision {
				typ = events.ContextDecision
			}
			return c.emit(tx, typ, p.ID, "Context added: "+rec.Title, rec)
		})
		return created{rec}, err
	}))
	r.Get("/context/{id}", s.get(func(c *Ctx) (any, error) {
		rec, err := repo(c).Get(c.R.Context(), c.WID(), c.Param("id"))
		if err != nil {
			return nil, apperr.NotFound("Context record")
		}
		revs, _ := repo(c).Revisions(c.R.Context(), c.WID(), rec.ID)
		return map[string]any{"record": rec, "revisions": revs}, nil
	}))
	r.Delete("/context/{id}", s.get(func(c *Ctx) (any, error) {
		rec, err := repo(c).Get(c.R.Context(), c.WID(), c.Param("id"))
		if err != nil {
			return nil, apperr.NotFound("Context record")
		}
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			if _, err := tx.Q.DeleteContextRecord(c.R.Context(), store.DeleteContextRecordParams{WorkspaceID: c.WID(), ID: rec.ID}); err != nil {
				return err
			}
			return c.emit(tx, "context.deleted", rec.ProjectID, "Context deleted: "+rec.Title, map[string]any{"id": rec.ID})
		})
		return map[string]any{"ok": true}, err
	}))
	r.Patch("/context/{id}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Title    *string `json:"title" validate:"omitempty,min=1,max=200"`
			Body     *string `json:"body" validate:"omitempty,max=10000"`
			Severity *string `json:"severity" validate:"omitempty,oneof=info low medium high"`
			Status   *string `json:"status" validate:"omitempty,oneof=active superseded resolved"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		var rec ctxengine.Record
		err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			rec, err = ctxengine.New(tx.Q).Update(c.R.Context(), c.WID(), c.Param("id"), ctxengine.Patch{Title: b.Title, Body: b.Body, Severity: b.Severity, Status: b.Status, AuthorID: c.P.User.ID})
			if err != nil {
				return apperr.NotFound("Context record")
			}
			return c.emit(tx, "context.updated", rec.ProjectID, "Context updated: "+rec.Title, rec)
		})
		return rec, err
	}))
	r.Get("/projects/{id}/context/compiled", s.get(func(c *Ctx) (any, error) {
		return repo(c).Compile(c.R.Context(), ctxengine.CompileRequest{WorkspaceID: c.WID(), ProjectID: c.Param("id")})
	}))
	r.Get("/projects/{id}/checkpoints", s.get(func(c *Ctx) (any, error) {
		cps, err := repo(c).Checkpoints(c.R.Context(), c.WID(), c.Param("id"))
		return map[string]any{"items": cps}, err
	}))
	r.Post("/projects/{id}/checkpoints", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Label          string `json:"label" validate:"required,min=1,max=120"`
			ConversationID string `json:"conversationId"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		if _, err := c.Q().GetProject(c.R.Context(), store.GetProjectParams{WorkspaceID: c.WID(), ID: c.Param("id")}); err != nil {
			return nil, apperr.NotFound("Project")
		}
		var cp ctxengine.Checkpoint
		err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			cp, err = ctxengine.New(tx.Q).Checkpoint(c.R.Context(), c.WID(), c.Param("id"), b.ConversationID, b.Label, c.P.User.ID)
			if err != nil {
				return err
			}
			return c.emit(tx, "context.checkpoint", c.Param("id"), "Checkpoint saved: "+b.Label, cp)
		})
		return created{cp}, err
	}))
}

// CRM ---------------------------------------------------------------------------------------------

func (s *Server) mountCRM(r chi.Router) {
	r.Get("/crm/summary", s.get(func(c *Ctx) (any, error) {
		ctx := c.R.Context()
		stages, _ := c.Q().ListStages(ctx, c.WID())
		opps, err := c.Q().ListOpportunities(ctx, store.ListOpportunitiesParams{WorkspaceID: c.WID(), Lim: 1000})
		if err != nil {
			return nil, err
		}
		type row struct {
			Stage      store.CrmStage `json:"stage"`
			Count      int            `json:"count"`
			ValueCents int64          `json:"valueCents"`
		}
		idx := map[string]*row{}
		var out []*row
		for _, st := range stages {
			rw := &row{Stage: st}
			idx[st.ID] = rw
			out = append(out, rw)
		}
		var open int64
		for _, o := range opps {
			if rw := idx[o.StageID]; rw != nil {
				rw.Count++
				rw.ValueCents += o.ValueCents
				if rw.Stage.Kind == "open" {
					open += o.ValueCents
				}
			}
		}
		nc, _ := c.Q().CountCompanies(ctx, store.CountCompaniesParams{WorkspaceID: c.WID()})
		nt, _ := c.Q().CountContacts(ctx, store.CountContactsParams{WorkspaceID: c.WID()})
		return map[string]any{"stages": out, "openValueCents": open, "companies": nc, "contacts": nt, "opportunities": len(opps)}, nil
	}))
	r.Get("/crm/stages", s.get(func(c *Ctx) (any, error) {
		rows, err := c.Q().ListStages(c.R.Context(), c.WID())
		return map[string]any{"items": nz(rows)}, err
	}))
	r.Post("/crm/stages", s.post(func(c *Ctx) (any, error) {
		var b struct {
			Name     string `json:"name" validate:"required,min=1,max=60"`
			Position int64  `json:"position" validate:"min=0"`
			Kind     string `json:"kind" validate:"omitempty,oneof=open won lost"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		if b.Kind == "" {
			b.Kind = "open"
		}
		var st store.CrmStage
		err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			if st, err = tx.Q.CreateStage(c.R.Context(), store.CreateStageParams{ID: ids.New(ids.Stage), WorkspaceID: c.WID(), Name: b.Name, Position: b.Position, Kind: b.Kind}); err != nil {
				return err
			}
			return c.emit(tx, "crm.stage_created", "", "CRM stage added: "+st.Name, st)
		})
		return created{st}, err
	}))
	r.Patch("/crm/stages/{id}", s.act(func(c *Ctx) (any, error) {
		var b struct {
			Name     *string `json:"name" validate:"omitempty,min=1,max=60"`
			Position *int64  `json:"position" validate:"omitempty,min=0"`
			Kind     *string `json:"kind" validate:"omitempty,oneof=open won lost"`
		}
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		st, err := c.Q().GetStage(c.R.Context(), store.GetStageParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err != nil {
			return nil, apperr.NotFound("Stage")
		}
		if b.Name != nil {
			st.Name = *b.Name
		}
		if b.Position != nil {
			st.Position = *b.Position
		}
		if b.Kind != nil {
			st.Kind = *b.Kind
		}
		return c.Q().UpdateStage(c.R.Context(), store.UpdateStageParams{Name: st.Name, Position: st.Position, Kind: st.Kind, WorkspaceID: c.WID(), ID: st.ID})
	}))
	r.Delete("/crm/stages/{id}", s.get(func(c *Ctx) (any, error) {
		n, _ := c.Q().CountOpportunitiesInStage(c.R.Context(), c.Param("id"))
		if n > 0 {
			return nil, apperr.Conflict("Move this stage's opportunities to another stage first.")
		}
		_, err := s.DB.W.DeleteStage(c.R.Context(), store.DeleteStageParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		return noContent{}, err
	}))

	r.Get("/crm/companies", s.get(func(c *Ctx) (any, error) {
		limit, offset := c.Page()
		rows, err := c.Q().ListCompanies(c.R.Context(), store.ListCompaniesParams{WorkspaceID: c.WID(), Q: c.Query("q"), Lim: limit, Off: offset})
		if err != nil {
			return nil, err
		}
		total, err := c.Q().CountCompanies(c.R.Context(), store.CountCompaniesParams{WorkspaceID: c.WID(), Q: c.Query("q")})
		return paged(rows, total, limit, offset), err
	}))
	type companyBody struct {
		Name     string `json:"name" validate:"required,min=1,max=160"`
		Domain   string `json:"domain" validate:"max=200"`
		Industry string `json:"industry" validate:"max=100"`
		Notes    string `json:"notes" validate:"max=5000"`
	}
	r.Post("/crm/companies", s.post(func(c *Ctx) (any, error) {
		var b companyBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		var row store.CrmCompany
		err := s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			if row, err = tx.Q.CreateCompany(c.R.Context(), store.CreateCompanyParams{ID: ids.New(ids.Company), WorkspaceID: c.WID(), Name: b.Name, Domain: b.Domain, Industry: b.Industry, Notes: b.Notes}); err != nil {
				return err
			}
			return c.emit(tx, "crm.company_created", "", "Company added: "+row.Name, row)
		})
		return created{row}, err
	}))
	r.Put("/crm/companies/{id}", s.act(func(c *Ctx) (any, error) {
		var b companyBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		row, err := c.S.DB.W.UpdateCompany(c.R.Context(), store.UpdateCompanyParams{Name: b.Name, Domain: b.Domain, Industry: b.Industry, Notes: b.Notes, WorkspaceID: c.WID(), ID: c.Param("id")})
		return row, notFoundIf(err, "Company")
	}))
	r.Delete("/crm/companies/{id}", s.get(func(c *Ctx) (any, error) {
		n, err := s.DB.W.DeleteCompany(c.R.Context(), store.DeleteCompanyParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err == nil && n == 0 {
			err = apperr.NotFound("Company")
		}
		return noContent{}, err
	}))

	r.Get("/crm/contacts", s.get(func(c *Ctx) (any, error) {
		limit, offset := c.Page()
		rows, err := c.Q().ListContacts(c.R.Context(), store.ListContactsParams{WorkspaceID: c.WID(), Q: c.Query("q"), Lim: limit, Off: offset})
		if err != nil {
			return nil, err
		}
		total, err := c.Q().CountContacts(c.R.Context(), store.CountContactsParams{WorkspaceID: c.WID(), Q: c.Query("q")})
		return paged(rows, total, limit, offset), err
	}))
	type contactBody struct {
		CompanyID string `json:"companyId"`
		Name      string `json:"name" validate:"required,min=1,max=160"`
		Email     string `json:"email" validate:"omitempty,email,max=200"`
		Phone     string `json:"phone" validate:"max=60"`
		Title     string `json:"title" validate:"max=120"`
		Notes     string `json:"notes" validate:"max=5000"`
	}
	r.Post("/crm/contacts", s.post(func(c *Ctx) (any, error) {
		var b contactBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		company, err := c.checkCompany(b.CompanyID)
		if err != nil {
			return nil, err
		}
		var row store.CrmContact
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			if row, err = tx.Q.CreateContact(c.R.Context(), store.CreateContactParams{ID: ids.New(ids.Contact), WorkspaceID: c.WID(), CompanyID: company, Name: b.Name,
				Email: b.Email, Phone: b.Phone, Title: b.Title, Notes: b.Notes}); err != nil {
				return err
			}
			return c.emit(tx, "crm.contact_created", "", "Contact added: "+row.Name, row)
		})
		return created{row}, err
	}))
	r.Put("/crm/contacts/{id}", s.act(func(c *Ctx) (any, error) {
		var b contactBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		company, err := c.checkCompany(b.CompanyID)
		if err != nil {
			return nil, err
		}
		row, err := s.DB.W.UpdateContact(c.R.Context(), store.UpdateContactParams{CompanyID: company, Name: b.Name, Email: b.Email, Phone: b.Phone, Title: b.Title, Notes: b.Notes,
			WorkspaceID: c.WID(), ID: c.Param("id")})
		return row, notFoundIf(err, "Contact")
	}))
	r.Delete("/crm/contacts/{id}", s.get(func(c *Ctx) (any, error) {
		n, err := s.DB.W.DeleteContact(c.R.Context(), store.DeleteContactParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err == nil && n == 0 {
			err = apperr.NotFound("Contact")
		}
		return noContent{}, err
	}))

	r.Get("/crm/opportunities", s.get(func(c *Ctx) (any, error) {
		limit, offset := c.Page()
		rows, err := c.Q().ListOpportunities(c.R.Context(), store.ListOpportunitiesParams{WorkspaceID: c.WID(), StageID: c.Query("stageId"), Lim: limit, Off: offset})
		if err != nil {
			return nil, err
		}
		total, err := c.Q().CountOpportunities(c.R.Context(), store.CountOpportunitiesParams{WorkspaceID: c.WID(), StageID: c.Query("stageId")})
		return paged(rows, total, limit, offset), err
	}))
	type oppBody struct {
		CompanyID  string `json:"companyId"`
		ContactID  string `json:"contactId"`
		StageID    string `json:"stageId" validate:"required"`
		Title      string `json:"title" validate:"required,min=1,max=200"`
		ValueCents int64  `json:"valueCents" validate:"min=0"`
		Currency   string `json:"currency" validate:"omitempty,len=3"`
		CloseDate  string `json:"closeDate" validate:"omitempty,datetime=2006-01-02"`
		Notes      string `json:"notes" validate:"max=5000"`
	}
	check := func(c *Ctx, b oppBody) (company, contact *string, err error) {
		if _, err = c.Q().GetStage(c.R.Context(), store.GetStageParams{WorkspaceID: c.WID(), ID: b.StageID}); err != nil {
			return nil, nil, apperr.Field("stageId", "is not a stage of this workspace")
		}
		if company, err = c.checkCompany(b.CompanyID); err != nil {
			return
		}
		if b.ContactID != "" {
			if _, err = c.Q().GetContact(c.R.Context(), store.GetContactParams{WorkspaceID: c.WID(), ID: b.ContactID}); err != nil {
				return nil, nil, apperr.Field("contactId", "is not a contact of this workspace")
			}
			contact = &b.ContactID
		}
		return
	}
	r.Post("/crm/opportunities", s.post(func(c *Ctx) (any, error) {
		var b oppBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		company, contact, err := check(c, b)
		if err != nil {
			return nil, err
		}
		if b.Currency == "" {
			b.Currency = "USD"
		}
		var row store.CrmOpportunity
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			if row, err = tx.Q.CreateOpportunity(c.R.Context(), store.CreateOpportunityParams{ID: ids.New(ids.Opportunity), WorkspaceID: c.WID(), CompanyID: company, ContactID: contact,
				StageID: b.StageID, Title: b.Title, ValueCents: b.ValueCents, Currency: strings.ToUpper(b.Currency), CloseDate: b.CloseDate, Notes: b.Notes}); err != nil {
				return err
			}
			return c.emit(tx, "crm.opportunity_created", "", "Opportunity added: "+row.Title, row)
		})
		return created{row}, err
	}))
	r.Put("/crm/opportunities/{id}", s.act(func(c *Ctx) (any, error) {
		var b oppBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		company, contact, err := check(c, b)
		if err != nil {
			return nil, err
		}
		if b.Currency == "" {
			b.Currency = "USD"
		}
		var row store.CrmOpportunity
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			if row, err = tx.Q.UpdateOpportunity(c.R.Context(), store.UpdateOpportunityParams{CompanyID: company, ContactID: contact, StageID: b.StageID, Title: b.Title,
				ValueCents: b.ValueCents, Currency: strings.ToUpper(b.Currency), CloseDate: b.CloseDate, Notes: b.Notes, WorkspaceID: c.WID(), ID: c.Param("id")}); err != nil {
				return notFoundIf(err, "Opportunity")
			}
			return c.emit(tx, "crm.opportunity_updated", "", "Opportunity updated: "+row.Title, row)
		})
		return row, err
	}))
	r.Delete("/crm/opportunities/{id}", s.get(func(c *Ctx) (any, error) {
		n, err := s.DB.W.DeleteOpportunity(c.R.Context(), store.DeleteOpportunityParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err == nil && n == 0 {
			err = apperr.NotFound("Opportunity")
		}
		return noContent{}, err
	}))
}

func (c *Ctx) checkCompany(id string) (*string, error) {
	if id == "" {
		return nil, nil
	}
	if _, err := c.Q().GetCompany(c.R.Context(), store.GetCompanyParams{WorkspaceID: c.WID(), ID: id}); err != nil {
		return nil, apperr.Field("companyId", "is not a company of this workspace")
	}
	return &id, nil
}

// operations ---------------------------------------------------------------------------------------

// OpsKind describes one operations record type. New kinds register here; storage is unchanged.
type OpsKind struct {
	ID     string     `json:"id"`
	Label  string     `json:"label"`
	Fields []OpsField `json:"fields"`
}

// OpsField is a kind-specific attribute stored in a record's data document.
type OpsField struct {
	Key   string `json:"key"`
	Label string `json:"label"`
	Type  string `json:"type"` // text|number|date
}

var opsKinds = []OpsKind{
	{"vendor", "Vendor", []OpsField{{"contact", "Contact", "text"}, {"renewal", "Renewal date", "date"}, {"monthlyCost", "Monthly cost (USD)", "number"}}},
	{"asset", "Asset", []OpsField{{"location", "Location", "text"}, {"serial", "Serial number", "text"}}},
	{"incident", "Incident", []OpsField{{"severity", "Severity", "text"}, {"impact", "Impact", "text"}}},
	{"process", "Process", []OpsField{{"owner", "Owner", "text"}, {"cadence", "Cadence", "text"}}},
}

func opsKindOK(id string) bool {
	for _, k := range opsKinds {
		if k.ID == id {
			return true
		}
	}
	return false
}

type opsBody struct {
	Kind     string         `json:"kind" validate:"required"`
	Title    string         `json:"title" validate:"required,min=1,max=200"`
	Status   string         `json:"status" validate:"omitempty,oneof=open in_progress done"`
	Priority string         `json:"priority" validate:"omitempty,oneof=low medium high urgent"`
	OwnerID  string         `json:"ownerId"`
	DueDate  string         `json:"dueDate" validate:"omitempty,datetime=2006-01-02"`
	Details  string         `json:"details" validate:"max=5000"`
	Data     map[string]any `json:"data"`
}

func (s *Server) mountOps(r chi.Router) {
	r.Get("/ops/kinds", s.get(func(c *Ctx) (any, error) { return map[string]any{"items": opsKinds}, nil }))
	r.Get("/ops/records", s.get(func(c *Ctx) (any, error) {
		limit, offset := c.Page()
		a := store.ListOpsRecordsParams{WorkspaceID: c.WID(), Kind: c.Query("kind"), Status: c.Query("status"), Q: c.Query("q"), Lim: limit, Off: offset}
		rows, err := c.Q().ListOpsRecords(c.R.Context(), a)
		if err != nil {
			return nil, err
		}
		total, err := c.Q().CountOpsRecords(c.R.Context(), store.CountOpsRecordsParams{WorkspaceID: a.WorkspaceID, Kind: a.Kind, Status: a.Status, Q: a.Q})
		return paged(rows, total, limit, offset), err
	}))
	prep := func(c *Ctx, b *opsBody) (*string, error) {
		if !opsKindOK(b.Kind) {
			return nil, apperr.Field("kind", "is not a known operations record type")
		}
		if b.Status == "" {
			b.Status = "open"
		}
		if b.Priority == "" {
			b.Priority = "medium"
		}
		return c.checkAssignee(b.OwnerID)
	}
	r.Post("/ops/records", s.post(func(c *Ctx) (any, error) {
		var b opsBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		owner, err := prep(c, &b)
		if err != nil {
			return nil, err
		}
		var row store.OpsRecord
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			if row, err = tx.Q.CreateOpsRecord(c.R.Context(), store.CreateOpsRecordParams{ID: ids.New(ids.Ops), WorkspaceID: c.WID(), Kind: b.Kind, Title: b.Title, Status: b.Status,
				Priority: b.Priority, OwnerID: owner, DueDate: b.DueDate, Details: b.Details, Data: jsonx.Of(orEmpty(b.Data))}); err != nil {
				return err
			}
			return c.emit(tx, "ops.record_created", "", "Operations record added: "+row.Title, row)
		})
		return created{row}, err
	}))
	r.Put("/ops/records/{id}", s.act(func(c *Ctx) (any, error) {
		var b opsBody
		if err := c.Bind(&b); err != nil {
			return nil, err
		}
		owner, err := prep(c, &b)
		if err != nil {
			return nil, err
		}
		var row store.OpsRecord
		err = s.Bus.Tx(c.R.Context(), func(tx *eventsTx) error {
			var err error
			if row, err = tx.Q.UpdateOpsRecord(c.R.Context(), store.UpdateOpsRecordParams{Kind: b.Kind, Title: b.Title, Status: b.Status, Priority: b.Priority, OwnerID: owner,
				DueDate: b.DueDate, Details: b.Details, Data: jsonx.Of(orEmpty(b.Data)), WorkspaceID: c.WID(), ID: c.Param("id")}); err != nil {
				return notFoundIf(err, "Record")
			}
			return c.emit(tx, "ops.record_updated", "", "Operations record updated: "+row.Title, row)
		})
		return row, err
	}))
	r.Delete("/ops/records/{id}", s.get(func(c *Ctx) (any, error) {
		n, err := s.DB.W.DeleteOpsRecord(c.R.Context(), store.DeleteOpsRecordParams{WorkspaceID: c.WID(), ID: c.Param("id")})
		if err == nil && n == 0 {
			err = apperr.NotFound("Record")
		}
		return noContent{}, err
	}))
}

func orEmpty(m map[string]any) map[string]any {
	if m == nil {
		return map[string]any{}
	}
	return m
}
