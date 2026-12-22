// Package apperr defines errors that carry an HTTP status and a stable machine-readable code.
package apperr

import (
	"database/sql"
	"errors"
	"fmt"
)

// Error is a client-facing error.
type Error struct {
	Status  int    `json:"-"`
	Code    string `json:"code"`
	Message string `json:"message"`
	Details any    `json:"details,omitempty"`
}

func (e *Error) Error() string { return e.Message }

// Issue is one field-level validation problem.
type Issue struct {
	Path    string `json:"path"`
	Message string `json:"message"`
}

// New builds an Error.
func New(status int, code, msg string) *Error { return &Error{Status: status, Code: code, Message: msg} }

// NotFound is a 404.
func NotFound(what string) *Error { return New(404, "NOT_FOUND", what+" not found") }

// Conflict is a 409.
func Conflict(msg string) *Error { return New(409, "CONFLICT", msg) }

// Forbidden is a 403.
func Forbidden(msg string) *Error { return New(403, "FORBIDDEN", msg) }

// Unauthorized is a 401.
func Unauthorized(msg string) *Error { return New(401, "UNAUTHENTICATED", msg) }

// Invalid is a 422 with optional field issues.
func Invalid(msg string, issues ...Issue) *Error {
	e := New(422, "VALIDATION", msg)
	if len(issues) > 0 {
		e.Details = map[string]any{"issues": issues}
	}
	return e
}

// Field is a 422 for a single field.
func Field(path, msg string) *Error { return Invalid(fmt.Sprintf("%s: %s", path, msg), Issue{Path: path, Message: msg}) }

// From converts any error into an *Error (sql.ErrNoRows becomes 404). Unknown errors become nil.
func From(err error) *Error {
	var e *Error
	if errors.As(err, &e) {
		return e
	}
	if errors.Is(err, sql.ErrNoRows) {
		return NotFound("Resource")
	}
	return nil
}
