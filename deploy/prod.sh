#!/usr/bin/env bash
# Prod mode: build the web app, embed it, build bin/relay, run the service.
#
# Usage: deploy/prod.sh [start|stop|status] [--open] [--foreground]
#   start (default)  Build, then (re)start the background service on 127.0.0.1:4402.
#   stop             Stop the background service.
#   status           Show service status.
#   --open           Open the browser after start.
#   --foreground     Run in the foreground (bin/relay start --foreground) instead of in the background.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

action=start
case "${1:-}" in
  start|stop|status) action="$1"; shift ;;
esac

case "$action" in
  stop) exec ./bin/relay stop ;;
  status) exec ./bin/relay status ;;
esac

open=0 fg=0
for a in "$@"; do
  case "$a" in
    --open) open=1 ;;
    --foreground) fg=1 ;;
    *) echo "unknown option: $a" >&2; exit 1 ;;
  esac
done

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing required tool: $1 ($2)" >&2; exit 1; }; }
need go "https://go.dev/dl/"
need pnpm "npm i -g pnpm"

make build
./bin/relay stop >/dev/null 2>&1 || true
if [ "$fg" = 1 ]; then exec ./bin/relay start --foreground; fi
./bin/relay start
./bin/relay status || true
if [ "$open" = 1 ]; then ./bin/relay web; fi
