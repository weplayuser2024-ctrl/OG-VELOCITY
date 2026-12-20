#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"
if [ ! -f "${BACKUP_FILE}" ]; then
  echo "Error: Backup file not found: ${BACKUP_FILE}"
  exit 1
fi

echo "[Restore] Verifying archive integrity: ${BACKUP_FILE}"
gzip -t "${BACKUP_FILE}"

if [ -f .env ]; then
  # shellcheck disable=SC1091
  source .env
fi

PG_CONTAINER="${POSTGRES_CONTAINER:-ogv-postgres}"
echo "[Restore] Restoring into Docker container ${PG_CONTAINER}..."
gunzip -c "${BACKUP_FILE}" | docker exec -i "${PG_CONTAINER}" psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-ogv_app}" -d "${POSTGRES_DB:-ogv_prod}"
echo "[Restore] Database restored successfully."
