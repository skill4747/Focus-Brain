#!/usr/bin/env bash
# Builds the app against the local e2e stack and serves it on :4173.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
set -a; . e2e/.env.e2e; set +a
unset E2E_SERVICE_ROLE_KEY E2E_DB_PASSWORD   # never visible to the bundler
npx vite build --outDir dist-e2e --emptyOutDir >/dev/null
pkill -f "vite preview --outDir dist-e2e" 2>/dev/null || true
nohup npx vite preview --outDir dist-e2e --port 4173 --strictPort > e2e/stack/preview.log 2>&1 &
for _ in $(seq 1 30); do curl -fs http://localhost:4173/ >/dev/null && break; sleep 0.5; done
echo "✔ app on http://localhost:4173"
