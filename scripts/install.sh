#!/usr/bin/env bash
# Build Relay and install the binary so `relay` works from any terminal.
# Usage: scripts/install.sh [install-dir]   (default: ~/.local/bin, or $RELAY_INSTALL_DIR)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${1:-${RELAY_INSTALL_DIR:-$HOME/.local/bin}}"

cd "$ROOT"
make build

mkdir -p "$DEST"
# Write to a temp name then rename, so a running relay binary is replaced safely.
install -m 0755 bin/relay "$DEST/relay.new"
mv -f "$DEST/relay.new" "$DEST/relay"
echo "installed: $DEST/relay"

case ":$PATH:" in
  *":$DEST:"*) ;;
  *)
    case "${SHELL:-}" in
      */zsh)  rc="$HOME/.zshrc" ;;
      */bash) rc="$HOME/.bashrc" ;;
      *)      rc="your shell profile" ;;
    esac
    echo
    echo "$DEST is not on your PATH. Add it with:"
    echo "  echo 'export PATH=\"$DEST:\$PATH\"' >> $rc && source $rc"
    ;;
esac

# A running service keeps the old binary until restarted.
if "$DEST/relay" status >/dev/null 2>&1; then
  echo "Relay service is running; restart it to use the new build: relay stop && relay start"
fi
