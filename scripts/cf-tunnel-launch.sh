#!/bin/bash
# Launch a Cloudflare quick tunnel to the combined SPA+FHE backend on :8791.
# The pkill pattern targets "tunnel --url" — this script's name is cf-tunnel-launch.sh,
# so the pattern never matches this launcher (prevents the self-kill bug).
# Run in the background; it stays alive as long as this process runs.
pkill -f "cloudflared tunnel --url" 2>/dev/null
sleep 1
exec /Users/apple/homebrew/opt/cloudflared/bin/cloudflared tunnel --url http://127.0.0.1:8791