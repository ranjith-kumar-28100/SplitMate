#!/usr/bin/env bash
# Start the SplitMate backend (FastAPI) and frontend (Vite) together.
# Press Ctrl+C once to stop both.
set -euo pipefail

# Always work from the directory this script lives in.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

# Use the workspace-local Node install if one is present (falls back to system Node).
if [ -d "$ROOT_DIR/.tools/node/bin" ]; then
  export PATH="$ROOT_DIR/.tools/node/bin:$PATH"
fi

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  echo ""
  echo "Shutting down..."
  [ -n "$FRONTEND_PID" ] && kill "$FRONTEND_PID" 2>/dev/null || true
  [ -n "$BACKEND_PID" ] && kill "$BACKEND_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

# Backend: FastAPI via uv (http://localhost:8000)
echo "Starting backend on http://localhost:8000 ..."
( cd "$ROOT_DIR/backend" && uv run uvicorn app.main:app --reload --port 8000 ) &
BACKEND_PID=$!

# Frontend: Vite dev server (http://localhost:5173)
echo "Starting frontend on http://localhost:5173 ..."
( cd "$ROOT_DIR/frontend" && npm run dev ) &
FRONTEND_PID=$!

echo ""
echo "SplitMate is starting:"
echo "  Frontend -> http://localhost:5173"
echo "  Backend  -> http://localhost:8000 (docs at /docs)"
echo "Press Ctrl+C to stop both."

# Wait for either process to exit, then cleanup runs via the trap.
wait -n
