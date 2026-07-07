#!/usr/bin/env bash
# Serve the Fieldline specimen and open it in Chrome.
set -e
cd "$(dirname "$0")"
PORT=8402
pkill -f "http.server $PORT" 2>/dev/null || true
python3 -m http.server $PORT --bind 127.0.0.1 >/dev/null 2>&1 &
for i in $(seq 1 40); do
  curl -sf "http://127.0.0.1:$PORT/" >/dev/null && break
  sleep 0.25
done
google-chrome "http://127.0.0.1:$PORT/" >/dev/null 2>&1 &
echo "http://127.0.0.1:$PORT/"
