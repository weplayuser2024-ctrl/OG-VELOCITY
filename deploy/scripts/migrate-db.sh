#!/usr/bin/env bash
set -euo pipefail

ACTION="${1:-up}"
if [ -f .env ]; then
  # shellcheck disable=SC1091
  source .env
fi

PG_CONTAINER="${POSTGRES_CONTAINER:-ogv-postgres}"
PG_USER="${POSTGRES_USER:-ogv_app}"
PG_DB="${POSTGRES_DB:-ogv_prod}"

if [ "${ACTION}" = "up" ]; then
  echo "[Migrate] Taking pre-migration safety backup first..."
  mkdir -p ./backups/postgres
  docker exec "${PG_CONTAINER}" pg_dump -U "${PG_USER}" -d "${PG_DB}" \
    | gzip -9 > "./backups/postgres/pre_migrate_$(date -u +%Y%m%dT%H%M%SZ).sql.gz"

  echo "[Migrate] Applying 0001_prod_indexes_and_tables.sql..."
  docker exec -i "${PG_CONTAINER}" psql -v ON_ERROR_STOP=1 -U "${PG_USER}" -d "${PG_DB}" \
    < ./deploy/migrations/0001_prod_indexes_and_tables.sql
  echo "[Migrate] Migration 0001 applied cleanly."
elif [ "${ACTION}" = "rollback" ]; then
  echo "[Migrate] Rolling back 0001_prod_indexes_and_tables.rollback.sql..."
  docker exec -i "${PG_CONTAINER}" psql -v ON_ERROR_STOP=1 -U "${PG_USER}" -d "${PG_DB}" \
    < ./deploy/migrations/0001_prod_indexes_and_tables.rollback.sql
  echo "[Migrate] Rollback 0001 completed cleanly."
else
  echo "Usage: $0 [up|rollback]"
  exit 1
fi
