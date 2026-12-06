#!/usr/bin/env bash
# Starts a throw-away local Supabase-compatible stack, applies the project's
# migrations + seed, and writes e2e/.env.e2e with the generated test keys.
# Usage: bash e2e/stack/setup.sh [up|down]
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
cd "$HERE"

if [ "${1:-up}" = "down" ]; then
  docker compose --profile api down -v
  pkill -f "e2e/stack/gateway.mjs" 2>/dev/null || true
  exit 0
fi

if [ ! -f .env ]; then
  POSTGRES_PASSWORD="$(openssl rand -hex 16)"
  JWT_SECRET="$(openssl rand -hex 32)"
  printf 'POSTGRES_PASSWORD=%s\nJWT_SECRET=%s\nSITE_URL=http://localhost:4173\n' "$POSTGRES_PASSWORD" "$JWT_SECRET" > .env
fi
set -a; . ./.env; set +a
ANON="$(JWT_SECRET="$JWT_SECRET" node "$HERE/jwt.mjs" anon)"
SERVICE="$(JWT_SECRET="$JWT_SECRET" node "$HERE/jwt.mjs" service_role)"
export ANON_KEY="$ANON" SERVICE_KEY="$SERVICE"

docker compose up -d --wait db mail
ADMIN=(docker compose exec -T -e PGPASSWORD="$POSTGRES_PASSWORD" db psql -h localhost -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q -X)
# Migrations run as "postgres", exactly like the hosted SQL editor / `supabase db push`.
PSQL=(docker compose exec -T -e PGPASSWORD="$POSTGRES_PASSWORD" db psql -h localhost -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${ADMIN[@]}" <<SQL
alter role authenticator        with password '$POSTGRES_PASSWORD';
alter role supabase_auth_admin  with password '$POSTGRES_PASSWORD';
alter role supabase_storage_admin with password '$POSTGRES_PASSWORD';
SQL

# Auth and Storage create their own schemas (auth.users, storage.objects) before
# the project's migrations run, exactly as on a hosted Supabase project.
docker compose --profile api up -d auth storage
echo "▸ waiting for GoTrue and Storage migrations"
for _ in $(seq 1 90); do
  curl -fs http://127.0.0.1:9999/health >/dev/null 2>&1 && curl -fs http://127.0.0.1:5000/status >/dev/null 2>&1 && break
  sleep 1
done
curl -fs http://127.0.0.1:9999/health >/dev/null
curl -fs http://127.0.0.1:5000/status >/dev/null

if [ "$("${PSQL[@]}" -tA -c "select to_regclass('public.profiles') is not null")" != "t" ]; then
  for f in "$ROOT"/supabase/migrations/*.sql; do
    echo "▸ $(basename "$f")"
    "${PSQL[@]}" < "$f"
  done
fi
echo "▸ seed.sql"
"${PSQL[@]}" < "$ROOT/supabase/seed.sql"

docker compose --profile api up -d rest
for _ in $(seq 1 30); do curl -fs http://127.0.0.1:3000/ >/dev/null 2>&1 && break; sleep 1; done

pkill -f "e2e/stack/gateway.mjs" 2>/dev/null || true
nohup node "$HERE/gateway.mjs" > "$HERE/gateway.log" 2>&1 &

cat > "$ROOT/e2e/.env.e2e" <<ENV
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=$ANON
VITE_SITE_URL=http://localhost:4173
# Test-only, used by the e2e helpers to read mail / seed data. Never shipped to the browser.
E2E_SERVICE_ROLE_KEY=$SERVICE
E2E_DB_PASSWORD=$POSTGRES_PASSWORD
ENV
echo "✔ stack ready: API http://127.0.0.1:54321, mail UI http://127.0.0.1:54324"
