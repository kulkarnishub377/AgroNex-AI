#!/usr/bin/env bash
# AgroNex AI - start the backend and open the app (macOS / Linux / Git Bash).
set -e
cd "$(dirname "$0")/backend"

# Stable JWT secret, generated once and kept out of git (backend/.jwt_secret).
[ -f .jwt_secret ] || python -c "import secrets;print(secrets.token_urlsafe(48),end='')" > .jwt_secret
export AGRONEX_JWT_SECRET="$(cat .jwt_secret)"

# Open the app a few seconds after the server starts.
( sleep 5; (xdg-open ../index.html || open ../index.html || start ../index.html) >/dev/null 2>&1 ) &

echo "Starting AgroNex AI backend on http://127.0.0.1:8000 (API docs: /docs) - Ctrl+C to stop"
exec python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
