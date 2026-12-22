#!/usr/bin/env bash
# Local CI/CD: test the dev tree, copy it to a separate prod folder, build there, restart the prod service.
#
# Usage: deploy/release.sh [release|rollback] [--skip-tests] [--open]
#   release (default)  tests -> rsync to prod dir -> build -> restart.
#   rollback           restore the previous binary and restart.
#   --skip-tests       skip go test, web typecheck/lint/unit tests.
#   --open             open the browser after restart.
#
# Environment:
#   KUBELAB_PROD_DIR  prod checkout path (default: $HOME/apps/kubelab-prod)
#   KUBELAB_HOME    data dir for the prod service (default: KubeLab OS default). Data is never copied or deleted.
set -euo pipefail

DEV_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROD_DIR="${KUBELAB_PROD_DIR:-$HOME/apps/kubelab-prod}"

if [ "$PROD_DIR" = "$DEV_DIR" ]; then echo "KUBELAB_PROD_DIR must differ from the dev tree" >&2; exit 1; fi

action=release skip=0 open=0
case "${1:-}" in release|rollback) action="$1"; shift ;; esac
for a in "$@"; do
  case "$a" in
    --skip-tests) skip=1 ;;
    --open) open=1 ;;
    *) echo "unknown option: $a" >&2; exit 1 ;;
  esac
done

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing required tool: $1 ($2)" >&2; exit 1; }; }
need go "https://go.dev/dl/"; need pnpm "npm i -g pnpm"; need rsync "brew install rsync"

restart() {
  (cd "$PROD_DIR" && ./bin/relay stop >/dev/null 2>&1 || true; ./bin/relay start && ./bin/relay status || true)
  if [ "$open" = 1 ]; then (cd "$PROD_DIR" && ./bin/relay web); fi
}

if [ "$action" = rollback ]; then
  [ -f "$PROD_DIR/bin/relay.prev" ] || { echo "no previous binary at $PROD_DIR/bin/relay.prev" >&2; exit 1; }
  (cd "$PROD_DIR/bin" && ./relay stop >/dev/null 2>&1 || true; mv relay relay.bad && mv relay.prev relay)
  restart
  echo "rolled back (failed build kept as bin/relay.bad)"
  exit 0
fi

if [ "$skip" = 0 ]; then
  echo "==> tests"
  (cd "$DEV_DIR" && make test)
fi

echo "==> sync $DEV_DIR -> $PROD_DIR"
mkdir -p "$PROD_DIR"
rsync -a --delete \
  --include '/.env.example' \
  --exclude '/bin/' --exclude '/.tmp/' --exclude '/.git/' --exclude '/.agents/' \
  --exclude 'node_modules/' --exclude 'apps/web/dist/' --exclude '/internal/webui/dist/*' \
  --exclude '.env' --exclude '.env.*' --exclude '.DS_Store' --exclude '*.db' --exclude '*.db-wal' --exclude '*.db-shm' \
  "$DEV_DIR/" "$PROD_DIR/"
# keep the embed placeholder the Go build expects
mkdir -p "$PROD_DIR/internal/webui/dist"
[ -f "$PROD_DIR/internal/webui/dist/index.html" ] || cp "$DEV_DIR/internal/webui/dist/index.html" "$PROD_DIR/internal/webui/dist/" 2>/dev/null || true

echo "==> build"
mkdir -p "$PROD_DIR/bin"
[ -f "$PROD_DIR/bin/relay" ] && cp "$PROD_DIR/bin/relay" "$PROD_DIR/bin/relay.prev"
(cd "$PROD_DIR" && make build)

echo "==> restart"
restart
echo "released to $PROD_DIR"
