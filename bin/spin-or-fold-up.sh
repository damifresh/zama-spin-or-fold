#!/usr/bin/env bash
# spin-or-fold bring-up — one command to start the full FHE game:
#   1. FHE node (port 8545)         2. backend + SPA (port 8791)
#   3. public Cloudflare quick tunnel -> prints the live URL
# Safe to re-run: it checks each layer and only (re)starts what's down.
set -uo pipefail

REPO="/Users/apple/Desktop/forge 4/workspace/zama-s5"
CFBIN="/Users/apple/homebrew/opt/cloudflared/bin/cloudflared"
OUTDIR="${TMPDIR:-/tmp}/spin-or-fold"
mkdir -p "$OUTDIR"
cd "$REPO"

# 1. FHE node on :8545 (hardhat node)
if ! curl -sS -m 3 -X POST http://127.0.0.1:8545 \
     -H 'content-type: application/json' \
     -d '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}'; then
  echo "[spin-or-fold] starting FHE node on :8545 (background) ..."
  (npx hardhat node > "$OUTDIR/node.log" 2>&1 &)
  sleep 3
fi

# 2. backend + SPA on :8791
if ! curl -sS -m 3 http://127.0.0.1:8791/health; then
  echo "[spin-or-fold] starting backend + SPA on :8791 (background) ..."
  (env PORT=8791 npx hardhat --network localhost task:serve-ui > "$OUTDIR/backend.log" 2>&1 &)
  sleep 3
fi

# 3. public quick tunnel (only if not already running)
URL_FILE="$OUTDIR/url.txt"
if pgrep -f "cloudflared tunnel --url" >/dev/null 2>&1 && [ -s "$URL_FILE" ]; then
  echo "[spin-or-fold] tunnel already running"
else
  # kill any stale tunnel (pattern cannot match this script's name)
  pkill -f "cloudflared tunnel --url" 2>/dev/null; sleep 1
  echo "[spin-or-fold] starting Cloudflare quick tunnel -> :8791 ..."
  nohup "$CFBIN" tunnel --url http://127.0.0.1:8791 > "$OUTDIR/tunnel.log" 2>&1 &
  # wait (up to 30 s) for the trycloudflare hostname to appear
  for i in $(seq 1 15); do
    URL=$(grep -oE "https://[a-z0-9-]+\.trycloudflare\.com" "$OUTDIR/tunnel.log" 2>/dev/null | head -1)
    [ -n "$URL" ] && break
    sleep 2
  done
  [ -n "${URL:-}" ] && echo "$URL" > "$URL_FILE"
fi

echo
echo "======================================================"
echo "  Spin-or-Fold is LIVE at:"
echo "  $(cat "$URL_FILE" 2>/dev/null || echo '  (see ' "$OUTDIR"/tunnel.log ')' )"
echo
echo "  layers: 8545=$(lsof -t -iTCP:8545 -sTCP:LISTEN >/dev/null 2>&1 && echo UP || echo down) | 8791=$(lsof -t -iTCP:8791 -sTCP:LISTEN >/dev/null 2>&1 && echo UP || echo down)"
echo "  logs:  $OUTDIR/{node,backend,tunnel}.log"
echo "  NOTE:  quick tunnels are ephemeral; for a permanent"
echo "         named tunnel, pair a Cloudflare token (see README)."
echo "======================================================"