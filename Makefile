SHELL := /bin/bash
BIN := bin/relay
VERSION ?= dev
LDFLAGS := -s -w
WEB := apps/web
EMBED := internal/webui/dist

.PHONY: help web embed build run dev dev-air dev-api dev-web seed reset-demo reset-db test test-go test-live-luna test-web e2e lint generate generate-api sqlc migrate-up migrate-down migrate-status cross clean

help:
	@grep -E '^[a-z-]+:' Makefile | cut -d: -f1 | tr '\n' ' '; echo

web:
	pnpm -C $(WEB) install --frozen-lockfile
	pnpm -C $(WEB) build

embed: web
	rm -rf $(EMBED)
	mkdir -p $(EMBED)
	cp -R $(WEB)/dist/. $(EMBED)/

build: embed
	CGO_ENABLED=0 go build -ldflags "$(LDFLAGS)" -o $(BIN) ./cmd/relay

run: build
	./$(BIN) start

# Dev: Air reloads the Go API on :4402. Vite reloads the web app on :4401.
dev-air:
	air -c .air.toml

dev-api:
	$(MAKE) dev-air

dev-web:
	pnpm -C $(WEB) dev

dev:
	$(MAKE) -j2 dev-api dev-web

seed:
	go run ./cmd/relay demo seed

reset-demo:
	go run ./cmd/relay demo reset --yes

test: test-go test-web

test-go:
	go test ./internal/...

test-live-luna:
	./scripts/test-live-codex-luna.sh

test-web:
	pnpm -C $(WEB) check-types
	pnpm -C $(WEB) lint
	pnpm -C $(WEB) test

e2e: build
	pnpm -C $(WEB) exec playwright install chromium
	pnpm -C $(WEB) test:e2e

lint:
	go vet ./...
	pnpm -C $(WEB) lint

generate: sqlc generate-api

sqlc:
	sqlc generate

generate-api:
	pnpm -C $(WEB) generate:api

# Migrations run automatically on start. These are for manual use (needs the goose CLI).
DB ?= $(HOME)/.local/share/kubelab/kubelab.db

reset-db:
	@printf 'Delete database and SQLite sidecars at %s? Type yes: ' "$(DB)"; read answer; test "$$answer" = yes
	@test "$(DB)" != "/" -a -n "$(DB)"
	rm -f "$(DB)" "$(DB)-wal" "$(DB)-shm"

migrate-up:
	goose -dir db/migrations sqlite3 $(DB) up
migrate-down:
	goose -dir db/migrations sqlite3 $(DB) down
migrate-status:
	goose -dir db/migrations sqlite3 $(DB) status

cross: embed
	@for t in linux/amd64 linux/arm64 darwin/amd64 darwin/arm64 windows/amd64; do \
	  os=$${t%/*}; arch=$${t#*/}; ext=; [ $$os = windows ] && ext=.exe; \
	  echo "building $$os/$$arch"; \
	  CGO_ENABLED=0 GOOS=$$os GOARCH=$$arch go build -ldflags "$(LDFLAGS)" -o bin/relay-$$os-$$arch$$ext ./cmd/relay || exit 1; \
	done

clean:
	rm -rf bin $(WEB)/dist
