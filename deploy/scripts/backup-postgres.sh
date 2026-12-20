#!/bin/sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILENAME="${PGDATABASE:-zayro_prod}_${TIMESTAMP}.sql.gz"
TARGET="${BACKUP_DIR}/${FILENAME}"

mkdir -p "${BACKUP_DIR}"

echo "[Backup] Starting PostgreSQL backup -> ${TARGET}"
pg_dump --format=plain --no-owner --no-privileges --clean --if-exists | gzip -9 > "${TARGET}.tmp"
mv "${TARGET}.tmp" "${TARGET}"

# Verify gzip archive integrity
gzip -t "${TARGET}"
SIZE_BYTES="$(wc -c < "${TARGET}")"
echo "[Backup] Completed and verified ${TARGET} (${SIZE_BYTES} bytes)"

# Prune backups older than retention window
find "${BACKUP_DIR}" -type f -name "*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
echo "[Backup] Retained backups from the last ${RETENTION_DAYS} days."
