#!/usr/bin/env bash
# Dev mode: hot reload. Air rebuilds the Go API on :4402, Vite serves the web app on :4401.
# Open http://localhost:4401. Ctrl+C stops both.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH="$HOME/go/bin:$PATH"
# Seed a local dev login (admin@kubelab.local) on every API start. Dev only.
# The password is generated once into .env.dev.local (gitignored) and reused on later runs.
DEV_ENV="$ROOT/.env.dev.local"
if [ ! -f "$DEV_ENV" ]; then
  pw="$(openssl rand -hex 16)"
  printf 'KUBELAB_DEV_ADMIN_PASSWORD=%s\nVITE_DEV_ADMIN_PASSWORD=%s\n' "$pw" "$pw" > "$DEV_ENV"
  chmod 600 "$DEV_ENV"
  echo "Generated dev admin password in $DEV_ENV" >&2
fi
set -a; . "$DEV_ENV"; set +a
export KUBELAB_DEV_ACCOUNTS=1

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing required tool: $1 ($2)" >&2; exit 1; }; }
need go "https://go.dev/dl/"
need pnpm "npm i -g pnpm"
need air "go install github.com/air-verse/air@latest"

pnpm -C apps/web install --frozen-lockfile
trap 'kill 0 2>/dev/null || true' EXIT INT TERM
air -c .air.toml &
pnpm -C apps/web dev &
wait
