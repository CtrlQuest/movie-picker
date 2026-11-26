#!/usr/bin/env sh
# Movie Picker - start on macOS / Linux.
#   ./start.sh          run the site
#   ./start.sh tunnel   run the site and a free Cloudflare quick tunnel
set -e
cd "$(dirname "$0")"

command -v node >/dev/null 2>&1 || { echo "Node.js is not installed. Get it from https://nodejs.org"; exit 1; }
[ -d node_modules ] || npm install --omit=dev --no-fund --no-audit
if [ ! -f .env ] && [ -f .env.example ]; then
  cp .env.example .env
  echo "Created .env from .env.example - edit it to set your Jellyfin server."
fi

if [ "$1" = "tunnel" ]; then
  command -v cloudflared >/dev/null 2>&1 || { echo "cloudflared is not installed: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/"; exit 1; }
  node server.js &
  SERVER_PID=$!
  trap 'kill $SERVER_PID 2>/dev/null' EXIT INT TERM
  echo "Starting a Cloudflare quick tunnel. Share the https://....trycloudflare.com address it prints."
  cloudflared tunnel --url http://localhost:3000
else
  exec node server.js
fi
