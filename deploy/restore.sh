#!/bin/sh
# * Restores a backup file into an empty database. Creates the database when it does not exist.
# * Usage: restore.sh BACKUP_FILE [DATABASE]. DATABASE defaults to PGDATABASE.
# * Connection settings come from the standard PG* variables.
set -u

log() {
  printf '%s %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*"
}

fail() {
  log "RESTORE FAILED: $*" >&2
  exit 1
}

[ $# -ge 1 ] || fail "usage: restore.sh BACKUP_FILE [DATABASE]"
file="$1"
database="${2:-${PGDATABASE:-}}"

[ -n "$database" ] || fail "no database given and PGDATABASE is not set"
case "$database" in
  *[!A-Za-z0-9_]*) fail "the database name may only have letters, digits, and underscores" ;;
esac
[ -r "$file" ] || fail "can't read $file"
pg_restore --list "$file" > /dev/null 2>&1 || fail "$file is not a backup that pg_restore can read"

sql() {
  psql -X -v ON_ERROR_STOP=1 --no-psqlrc --tuples-only --no-align --dbname="$1" --command="$2"
}

exists=$(sql postgres "SELECT 1 FROM pg_database WHERE datname = '$database'") || fail "could not connect to PostgreSQL"
if [ -z "$exists" ]; then
  sql postgres "CREATE DATABASE \"$database\"" > /dev/null || fail "could not create the database $database"
fi

tables=$(sql "$database" "SELECT count(*) FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema')") || fail "could not read the database $database"
[ "$tables" = "0" ] || fail "the database $database is not empty. Drop and create it first, so a restore never overwrites data"

log "Restoring $file into $database"
pg_restore --no-owner --no-acl --exit-on-error --dbname="$database" "$file" || fail "pg_restore stopped part way. Drop the database $database and try again"

log "Restore finished: $database"
