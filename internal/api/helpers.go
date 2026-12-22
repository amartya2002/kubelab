package api

import (
	"bufio"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"reflect"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/go-playground/validator/v10"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/auth"
	"github.com/psylog/relay/internal/store"
)

type bufioRW = bufio.ReadWriter

func hijack(w http.ResponseWriter) (net.Conn, *bufio.ReadWriter, error) {
	h, ok := w.(http.Hijacker)
	if !ok {
		return nil, nil, errors.New("hijack unsupported")
	}
	return h.Hijack()
}

func constantEq(a, b string) bool {
	return a != "" && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

var validate = func() *validator.Validate {
	v := validator.New(validator.WithRequiredStructEnabled())
	v.RegisterTagNameFunc(func(f reflect.StructField) string {
		name := strings.SplitN(f.Tag.Get("json"), ",", 2)[0]
		if name == "-" || name == "" {
			return f.Name
		}
		return name
	})
	return v
}()

// Ctx carries one request through a handler.
type Ctx struct {
	W  http.ResponseWriter
	R  *http.Request
	P  *auth.Principal
	WS *store.Workspace
	S  *Server
}

// Q is the reader query set.
func (c *Ctx) Q() *store.Queries { return c.S.DB.R }

// Param returns a URL parameter.
func (c *Ctx) Param(name string) string { return chi.URLParam(c.R, name) }

// WID is the workspace ID of a workspace-scoped request.
func (c *Ctx) WID() string { return c.WS.ID }

// Query returns a query-string value.
func (c *Ctx) Query(name string) string { return strings.TrimSpace(c.R.URL.Query().Get(name)) }

// Bind decodes and validates a JSON body into dst.
func (c *Ctx) Bind(dst any) error {
	dec := json.NewDecoder(io.LimitReader(c.R.Body, 1<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		if errors.Is(err, io.EOF) {
			return apperr.Invalid("A JSON body is required.")
		}
		return apperr.Invalid("Invalid JSON: " + err.Error())
	}
	if err := validate.Struct(dst); err != nil {
		var ve validator.ValidationErrors
		if errors.As(err, &ve) {
			issues := make([]apperr.Issue, 0, len(ve))
			for _, fe := range ve {
				issues = append(issues, apperr.Issue{Path: fe.Field(), Message: describeValidation(fe)})
			}
			return apperr.Invalid(issues[0].Path+": "+issues[0].Message, issues...)
		}
		return apperr.Invalid(err.Error())
	}
	return nil
}

func describeValidation(fe validator.FieldError) string {
	switch fe.Tag() {
	case "required":
		return "is required"
	case "min":
		return "must be at least " + fe.Param() + " characters"
	case "max":
		return "must be at most " + fe.Param() + " characters"
	case "oneof":
		return "must be one of: " + strings.ReplaceAll(fe.Param(), " ", ", ")
	case "email":
		return "must be a valid email address"
	}
	return "is invalid (" + fe.Tag() + ")"
}

// Page reads limit/offset with sane bounds.
func (c *Ctx) Page() (limit, offset int64) {
	limit, offset = 50, 0
	if v, err := strconv.Atoi(c.Query("limit")); err == nil && v > 0 {
		limit = int64(min(v, 200))
	}
	if v, err := strconv.Atoi(c.Query("offset")); err == nil && v > 0 {
		offset = int64(v)
	}
	return
}

// Paged is the list envelope.
type Paged[T any] struct {
	Items  []T   `json:"items"`
	Total  int64 `json:"total"`
	Limit  int64 `json:"limit"`
	Offset int64 `json:"offset"`
}

func paged[T any](items []T, total, limit, offset int64) Paged[T] {
	if items == nil {
		items = []T{}
	}
	return Paged[T]{Items: items, Total: total, Limit: limit, Offset: offset}
}

// noContent marks a handler result that answers 204.
type noContent struct{}

type created struct{ v any }

func (s *Server) wrap(status int, fn func(c *Ctx) (any, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c := &Ctx{W: w, R: r, P: principalOf(r), S: s}
		c.WS, _ = r.Context().Value(keyWorkspace).(*store.Workspace)
		out, err := fn(c)
		if err != nil {
			s.fail(w, r, err)
			return
		}
		switch v := out.(type) {
		case noContent:
			w.WriteHeader(http.StatusNoContent)
		case created:
			writeJSON(w, http.StatusCreated, v.v)
		default:
			writeJSON(w, status, out)
		}
	}
}

func (s *Server) fail(w http.ResponseWriter, r *http.Request, err error) {
	if e := apperr.From(err); e != nil {
		writeError(w, r, e)
		return
	}
	if isConstraint(err) {
		writeError(w, r, apperr.Conflict("That conflicts with existing data (a name is already used, or something still references it)."))
		return
	}
	s.Log.Error("request failed", "path", r.URL.Path, "err", err, "request", requestIDOf(r))
	writeError(w, r, apperr.New(500, "INTERNAL", "Something went wrong."))
}

func isConstraint(err error) bool {
	m := err.Error()
	return strings.Contains(m, "constraint failed") || strings.Contains(m, "UNIQUE constraint")
}

func (s *Server) get(fn func(c *Ctx) (any, error)) http.HandlerFunc  { return s.wrap(200, fn) }
func (s *Server) post(fn func(c *Ctx) (any, error)) http.HandlerFunc { return s.wrap(201, fn) }

// ok wraps a result for 200 even on POST.
func (s *Server) act(fn func(c *Ctx) (any, error)) http.HandlerFunc { return s.wrap(200, fn) }

func notFoundIf(err error, what string) error {
	if err != nil && (errors.Is(err, errNoRows) || strings.Contains(err.Error(), "no rows")) {
		return apperr.NotFound(what)
	}
	return err
}
