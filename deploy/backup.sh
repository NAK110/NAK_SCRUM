#!/bin/sh
# * Makes one backup of the database, copies it to the second location, and removes backups older than BACKUP_KEEP_DAYS.
# * Connection settings come from the standard PG* variables. Any failure prints "BACKUP FAILED" to stderr and exits 1.
set -u

BACKUP_DIR="${BACKUP_DIR:-/backups}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
BACKUP_SECOND_LOCATION="${BACKUP_SECOND_LOCATION:-}"
partial=""

log() {
  printf '%s %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*"
}

fail() {
  log "BACKUP FAILED: $*" >&2
  [ -n "$partial" ] && rm -f "$partial"
  exit 1
}

# * Deleting everything older than KEEP-1 whole days leaves KEEP backups when one runs each night.
prune() {
  find "$1" -maxdepth 1 -name "${PGDATABASE}-*.dump" -mtime "+$((BACKUP_KEEP_DAYS - 1))" -delete
}

[ -n "${PGDATABASE:-}" ] || fail "PGDATABASE is not set"
[ -n "$BACKUP_SECOND_LOCATION" ] || fail "BACKUP_SECOND_LOCATION is not set, so the backup would not leave this server"
[ -d "$BACKUP_DIR" ] && [ -w "$BACKUP_DIR" ] || fail "the backup folder $BACKUP_DIR is missing or not writable"
[ -d "$BACKUP_SECOND_LOCATION" ] && [ -w "$BACKUP_SECOND_LOCATION" ] || fail "the second location $BACKUP_SECOND_LOCATION is missing or not writable"

name="${PGDATABASE}-$(date -u '+%Y%m%dT%H%M%SZ').dump"
partial="$BACKUP_DIR/$name.partial"

log "Backing up $PGDATABASE to $BACKUP_DIR/$name"
pg_dump --format=custom --no-owner --no-acl --file="$partial" || fail "pg_dump could not read the database"
pg_restore --list "$partial" > /dev/null || fail "the new backup can't be read back"
mv "$partial" "$BACKUP_DIR/$name" || fail "could not move the finished backup into place"
partial=""

prune "$BACKUP_DIR" || fail "could not remove old backups from $BACKUP_DIR"

partial="$BACKUP_SECOND_LOCATION/$name.partial"
cp "$BACKUP_DIR/$name" "$partial" || fail "could not copy the backup to $BACKUP_SECOND_LOCATION"
cmp -s "$BACKUP_DIR/$name" "$partial" || fail "the copy in $BACKUP_SECOND_LOCATION differs from the backup"
mv "$partial" "$BACKUP_SECOND_LOCATION/$name" || fail "could not move the copy into place in $BACKUP_SECOND_LOCATION"
partial=""

prune "$BACKUP_SECOND_LOCATION" || fail "could not remove old backups from $BACKUP_SECOND_LOCATION"

log "Backup finished: $name"
