// Package db opens SQLite with the right pragmas, split into one writer and several readers.
package db

import (
	"context"
	"database/sql"
	"fmt"
	"net/url"
	"path/filepath"
	"time"

	"github.com/pressly/goose/v3"
	_ "modernc.org/sqlite" // driver

	relaydb "github.com/psylog/relay/db"
	"github.com/psylog/relay/internal/store"
)

// DB wraps a single-connection writer pool and a multi-connection reader pool over one WAL database.
type DB struct {
	Path  string
	Write *sql.DB
	Read  *sql.DB
	// W runs queries on the writer; R on the readers. Use Tx for multi-statement writes.
	W *store.Queries
	R *store.Queries
}

func dsn(path string, extra ...string) string {
	q := url.Values{}
	q.Add("_pragma", "foreign_keys(1)")
	q.Add("_pragma", "journal_mode(WAL)")
	q.Add("_pragma", "busy_timeout(5000)")
	q.Add("_pragma", "synchronous(NORMAL)")
	for i := 0; i+1 < len(extra); i += 2 {
		q.Add(extra[i], extra[i+1])
	}
	return "file:" + filepath.ToSlash(path) + "?" + q.Encode()
}

// Open opens (creating if needed) the database at path and applies migrations.
func Open(ctx context.Context, path string) (*DB, error) {
	// BEGIN IMMEDIATE avoids deadlocks from read->write lock upgrades.
	w, err := sql.Open("sqlite", dsn(path, "_txlock", "immediate"))
	if err != nil {
		return nil, err
	}
	w.SetMaxOpenConns(1)
	w.SetConnMaxLifetime(0)
	r, err := sql.Open("sqlite", dsn(path, "_pragma", "query_only(1)"))
	if err != nil {
		_ = w.Close()
		return nil, err
	}
	r.SetMaxOpenConns(8)
	r.SetMaxIdleConns(4)
	r.SetConnMaxIdleTime(5 * time.Minute)
	d := &DB{Path: path, Write: w, Read: r, W: store.New(w), R: store.New(r)}
	if err := w.PingContext(ctx); err != nil {
		_ = d.Close()
		return nil, fmt.Errorf("open database %s: %w", path, err)
	}
	if err := Migrate(ctx, w); err != nil {
		_ = d.Close()
		return nil, err
	}
	return d, nil
}

// Migrate applies all pending embedded migrations.
func Migrate(ctx context.Context, conn *sql.DB) error {
	goose.SetBaseFS(relaydb.Migrations)
	goose.SetLogger(goose.NopLogger())
	if err := goose.SetDialect("sqlite3"); err != nil {
		return err
	}
	if err := goose.UpContext(ctx, conn, "migrations"); err != nil {
		return fmt.Errorf("migrate: %w", err)
	}
	return nil
}

// Version returns the current goose schema version.
func (d *DB) Version(ctx context.Context) (int64, error) {
	goose.SetBaseFS(relaydb.Migrations)
	if err := goose.SetDialect("sqlite3"); err != nil {
		return 0, err
	}
	return goose.GetDBVersionContext(ctx, d.Read)
}

// Tx runs fn inside an IMMEDIATE write transaction, committing when fn returns nil.
func (d *DB) Tx(ctx context.Context, fn func(q *store.Queries) error) error {
	tx, err := d.Write.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	if err := fn(d.W.WithTx(tx)); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}

// Close closes both pools.
func (d *DB) Close() error {
	e1 := d.Read.Close()
	if e2 := d.Write.Close(); e2 != nil {
		return e2
	}
	return e1
}
