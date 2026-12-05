#!/usr/bin/env bash
# Applies every migration + seed to a throw-away local PostgreSQL cluster and
# runs the database test suite. Requires PostgreSQL 15+ binaries.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SUPA="$(cd "$HERE/.." && pwd)"
PGBIN="${PGBIN:-$(pg_config --bindir 2>/dev/null || ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}"
WORK="$(mktemp -d)"
DATA="$WORK/data"
SOCK="$WORK/sock"
mkdir -p "$SOCK"

RUN=()
if [ "$(id -u)" = "0" ]; then
  chown -R postgres:postgres "$WORK"
  chmod 755 "$WORK"
  RUN=(runuser -u postgres --)
fi

cleanup() {
  "${RUN[@]}" "$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

"${RUN[@]}" "$PGBIN/initdb" -D "$DATA" -U postgres --auth=trust >/dev/null
"${RUN[@]}" "$PGBIN/pg_ctl" -D "$DATA" -o "-k $SOCK -c listen_addresses=''" -w start >/dev/null

PSQL=("${RUN[@]}" "$PGBIN/psql" -h "$SOCK" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X -t -A)

echo "▸ Supabase shim"
"${PSQL[@]}" -f "$HERE/auth_shim.sql"
for f in "$SUPA"/migrations/*.sql; do
  echo "▸ $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
echo "▸ seed.sql (applied twice to verify idempotency)"
"${PSQL[@]}" -f "$SUPA/seed.sql"
"${PSQL[@]}" -f "$SUPA/seed.sql"
echo "▸ database tests"
"${PSQL[@]}" -f "$HERE/database.test.sql" 2>&1 | sed -n 's/^psql:[^ ]* NOTICE:  /  /p; /ERROR/p'
echo "✔ All database tests passed"
