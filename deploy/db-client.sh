# Executed with sh -c inside the database container.
set +x
set -eu
unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGSERVICE PGSERVICEFILE PGOPTIONS PGPASSFILE PGPASSWORD
export PGCONNECT_TIMEOUT=10
umask 077
directory=$(mktemp -d /tmp/myway-pgpass.XXXXXXXX)
trap 'rm -f "$directory/pgpass"; rmdir "$directory"' EXIT
trap 'exit 1' HUP INT TERM
escape() {
    case "$1" in
        *"
"*|*"$(printf '\r')"*) echo "Unsupported line break in PostgreSQL password-file field" >&2; exit 1 ;;
    esac
    printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/:/\\:/g'
}
database=$(escape "$POSTGRES_DB")
username=$(escape "$POSTGRES_USER")
password=$(escape "$POSTGRES_PASSWORD")
printf '*:5432:%s:%s:%s\n' "$database" "$username" "$password" > "$directory/pgpass"
unset password POSTGRES_PASSWORD POSTGRES_MIGRATION_PASSWORD POSTGRES_RUNTIME_PASSWORD
PGPASSFILE="$directory/pgpass" "$@" --no-password --host="${MYWAY_DB_CLIENT_HOST:-/var/run/postgresql}" \
    --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"
