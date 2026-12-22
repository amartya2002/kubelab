// Package db embeds the goose migrations so the single binary can migrate its own database.
package db

import "embed"

// Migrations holds the SQL migration files.
//
//go:embed migrations/*.sql
var Migrations embed.FS
