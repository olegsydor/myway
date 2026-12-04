#!/bin/sh
# Run from a local Docker host with no other stack using 172.30.24.0/24.
set -eu
mode=${1:-clean}
case "$mode" in clean|existing) ;; *) echo "Usage: $0 [clean|existing]" >&2; exit 2 ;; esac
if ! curl --version | grep -q '^Features:.* HTTP2'; then
    echo "Production smoke requires curl with HTTP/2 support." >&2
    exit 1
fi
cd "$(dirname "$0")/../.."
umask 077
work=$(mktemp -d "${TMPDIR:-/tmp}/myway-cp2.XXXXXX")
project=$(basename "$work" | tr '[:upper:]' '[:lower:]' | tr '.' '-')
env_file="$work/smoke.env"
origin=https://localhost:18443

legacy_db=false
if [ "$mode" = existing ]; then legacy_db=true; fi

compose() {
    if [ "$legacy_db" = true ]; then set -- --file deploy/smoke/legacy-db.yml "$@"; fi
    docker compose --project-name "$project" --file docker-compose.prod.yml \
        --file deploy/smoke/compose.yml --env-file "$env_file" "$@"
}

context=$(docker context show)
endpoint=$(docker context inspect "$context" --format '{{.Endpoints.docker.Host}}')
case "${DOCKER_HOST:-$endpoint}" in
    unix://*) ;;
    *) echo "Use the local Docker Unix socket for this smoke test." >&2; exit 1 ;;
esac

# Compose gives inherited variables precedence over its explicit env file.
unset MYWAY_RELEASE SMOKE_DIR PUBLIC_ORIGIN MYWAY_HTTP_BIND MYWAY_HTTPS_BIND \
    CADDY_TLS_DIRECTIVE CADDY_WWW_SITE MYWAY_HSTS_MAX_AGE POSTGRES_ADMIN_PASSWORD POSTGRES_MIGRATION_PASSWORD \
    POSTGRES_PASSWORD AUTH_SECRET SMTP_HOST SMTP_PORT SMTP_FROM SMTP_USERNAME SMTP_PASSWORD \
    REGISTRATION_ENABLED COMPOSE_PROFILES

cat > "$env_file" <<ENV
MYWAY_RELEASE=$project
SMOKE_DIR='$work'
PUBLIC_ORIGIN=$origin
MYWAY_HTTP_BIND=127.0.0.1:18080
MYWAY_HTTPS_BIND=127.0.0.1:18443
CADDY_TLS_DIRECTIVE=tls internal
POSTGRES_ADMIN_PASSWORD='dummy admin @ : / % # \\ escaped'
POSTGRES_MIGRATION_PASSWORD='dummy migrator @ : / % #'
POSTGRES_PASSWORD='dummy runtime @ : / % #'
AUTH_SECRET='cp2-local-synthetic-secret-only-0123456789abc'
SMTP_HOST=smtp
SMTP_PORT=1587
SMTP_FROM='MyWay <noreply@localhost>'
SMTP_USERNAME=cp2-local
SMTP_PASSWORD=cp2-local-smtp
ENV
echo "Smoke project and release: $project"
echo "Smoke evidence and synthetic backup: $work"
finish() {
    docker rm -fv "$project-public-headers" >/dev/null 2>&1 || true
    compose logs --no-color db api caddy smtp > "$work/services.log" || true
    compose down >/dev/null
}
trap finish EXIT
mkdir "$work/mail"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=smtp \
    -addext subjectAltName=DNS:smtp -keyout "$work/smtp.key" -out "$work/smtp.crt"
chmod 644 "$work/smtp.crt"

check() {
    python3 deploy/smoke/check.py "$@" --ca "$work/caddy-ca.crt" --mail "$work/mail"
}

. deploy/smoke/database-auth.sh

compose config --quiet
compose build api caddy
compose run --rm --no-deps api python -c 'from app.core.config import get_settings; get_settings()'
if compose run --rm --no-deps -e SMTP_PASSWORD=replace-local-placeholder api \
    python -c 'from app.core.config import get_settings; get_settings()' > "$work/rejected-config.log" 2>&1
then
    echo "Production accepted a placeholder SMTP password." >&2
    exit 1
fi
grep -q 'Production requires private database and SMTP credentials' "$work/rejected-config.log"
if grep -q 'replace-local-placeholder' "$work/rejected-config.log"; then
    echo "Production validation logged a placeholder credential value." >&2
    exit 1
fi
compose config --format json | python3 deploy/caddy-preflight.py
. deploy/smoke/hsts.sh

# Use the real public hostnames through curl --connect-to and force local issuance.
# Validate the unmodified production config above without network access.
sed '1a\
	local_certs
' deploy/Caddyfile > "$work/Caddyfile.public"
chmod 644 "$work/Caddyfile.public"
for age in 300 31536000; do
    docker run --rm --network none -e PUBLIC_ORIGIN=https://mywaygraph.com \
        -e CADDY_WWW_SITE=www.mywaygraph.com -e MYWAY_HSTS_MAX_AGE="$age" \
        "myway/edge:$project" caddy validate --config /etc/caddy/Caddyfile
    public="$project-public-headers"
    docker run -d --name "$public" -p 127.0.0.1::80 -p 127.0.0.1::443 \
        -e PUBLIC_ORIGIN=https://mywaygraph.com -e CADDY_WWW_SITE=www.mywaygraph.com \
        -e MYWAY_HSTS_MAX_AGE="$age" -v "$work/Caddyfile.public:/etc/caddy/Caddyfile:ro" \
        "myway/edge:$project" >/dev/null
    http_bind=$(docker port "$public" 80/tcp)
    https_bind=$(docker port "$public" 443/tcp)
    attempt=0
    until docker exec "$public" cat /data/caddy/pki/authorities/local/root.crt > "$work/caddy-public-ca.crt" 2>/dev/null &&
        curl --noproxy '*' --silent --fail --cacert "$work/caddy-public-ca.crt" \
            --connect-to "mywaygraph.com:443:$https_bind" https://mywaygraph.com/ >/dev/null
    do
        attempt=$((attempt + 1))
        test "$attempt" -lt 15
        sleep 1
    done
    python3 deploy/smoke/check.py public-headers --ca "$work/caddy-public-ca.crt" \
        --public-ports "${http_bind##*:}" "${https_bind##*:}" --hsts-age "$age"
    docker rm -fv "$public" >/dev/null
done
compose up -d --wait db smtp
if [ "$mode" = existing ]; then
    # Reproduce the accepted CP3 bootstrap on a disposable volume.
    sql "ALTER DEFAULT PRIVILEGES FOR ROLE myway_migrate IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO myway_runtime;
         ALTER DEFAULT PRIVILEGES FOR ROLE myway_migrate IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO myway_runtime;"
    compose run --rm migrate alembic upgrade a24a01e4b901
    test "$(sql "SELECT has_table_privilege('myway_runtime', 'public.alembic_version', 'UPDATE')")" = t
else
    compose run --rm migrate
fi
test "$(sql "SELECT count(*) FROM pg_roles WHERE rolname IN ('myway_runtime','myway_migrate') AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication)")" = 2
test "$(sql "SELECT has_schema_privilege('myway_runtime', 'public', 'CREATE')")" = f
compose up -d --wait --no-build api caddy
attempt=0
until compose exec -T caddy cat /data/caddy/pki/authorities/local/root.crt > "$work/caddy-ca.crt" 2>/dev/null &&
    curl --silent --fail --cacert "$work/caddy-ca.crt" "$origin/api/health" >/dev/null
do
    attempt=$((attempt + 1))
    test "$attempt" -lt 15
    sleep 1
done
check prelaunch
check headers
compose exec -T api python - < deploy/smoke/direct_headers.py
if [ "$mode" = existing ]; then
    (export REGISTRATION_ENABLED=true; compose up -d --wait --no-build api)
    check lifecycle
    before=$(sql "SELECT id, email_normalized FROM users ORDER BY id")
    compose stop caddy api
    compose run --rm migrate
    test "$(sql "SELECT id, email_normalized FROM users ORDER BY id")" = "$before"
    compose run --rm migrate alembic downgrade a24a01e4b901
    test "$(sql "SELECT has_table_privilege('myway_runtime', 'public.alembic_version', 'UPDATE')")" = t
    compose run --rm migrate
    compose up -d --wait --no-build api caddy
fi
compose run --rm migrate
test "$(sql 'SELECT version_num FROM alembic_version')" = a24b01e4b901
if [ "$mode" = existing ]; then transition_hba; else check_hardened_hba; fi
compose run --rm --no-deps migrate alembic current
sql "SET ROLE myway_migrate; CREATE TABLE public.acl_internal_probe (id int); CREATE SEQUENCE public.acl_internal_seq;"
# Simulate ACL loss on an already-stamped restore and prove reconciliation is repeatable.
sql "REVOKE SELECT ON public.node_types FROM myway_runtime"
compose run --rm migrate python -m app.commands.database_acl
compose run --rm migrate python -m app.commands.database_acl
compose exec -T api python - < deploy/smoke/database_acl.py
sql "DROP TABLE public.acl_internal_probe; DROP SEQUENCE public.acl_internal_seq;"

for service in api db; do
    container=$(compose ps -q "$service")
    test "$(docker inspect --format '{{len .HostConfig.PortBindings}}' "$container")" = 0
done
if compose exec -T caddy getent hosts db; then
    echo "Database resolves on the edge network." >&2
    exit 1
fi

if [ "$mode" = clean ]; then
    (export REGISTRATION_ENABLED=true; compose up -d --wait --no-build api)
    check lifecycle
    compose up -d --wait --no-build api
fi
invite_result=$(compose exec -T api python -m app.commands.auth invite --email invite-smoke@example.com)
printf '%s\n' "$invite_result" | python3 -c '
import json, sys
result = json.load(sys.stdin)
assert type(result["user_id"]) is int and result["user_id"] > 0
assert result == dict(action="invite", created=True, user_id=result["user_id"], outcome="email_submitted")
'
check invitation
compose exec -T api python - refresh < deploy/smoke/database_acl.py
# Expire only this synthetic account's mail cooldown so the reset can run immediately.
sql "DELETE FROM auth_rate_limits WHERE key=encode(sha256(convert_to('mail:cooldown:cp2-a@example.com', 'UTF8')), 'hex')"
check reset
owner_id=$(sql "SELECT id FROM users WHERE email_normalized='cp2-a@example.com'")
compose exec -T api python -m app.commands.auth grant-pro "$owner_id" --source manual
compose exec -T api python -m app.commands.auth list-entitlements "$owner_id"
grant_id=$(sql "SELECT id FROM entitlement_grants WHERE user_id=$owner_id")
compose exec -T api python -m app.commands.auth revoke-pro "$grant_id"
test "$(sql "SELECT revoked_at IS NOT NULL FROM entitlement_grants WHERE id=$grant_id")" = t
compose exec -T api python -m app.commands.auth grant-pro "$owner_id" --source manual
other_id=$(sql "SELECT id FROM users WHERE email_normalized='cp2-b@example.com'")
# A revoked grant exercises the purge FK without changing this account's effective plan.
compose exec -T api python -m app.commands.auth grant-pro "$other_id" --source manual
other_grant=$(sql "SELECT id FROM entitlement_grants WHERE user_id=$other_id")
compose exec -T api python -m app.commands.auth revoke-pro "$other_grant"
check workspace --plan pro
check authenticated-headers

# These containers present distinct TCP peers to Caddy. The 11th attempt from the first
# peer must be throttled despite changing spoofed headers. The second peer gets its own bucket.
for pair in '10 11 ipv4' '11 1 ipv4' '12 1 ipv6'; do
    set -- $pair
    docker run --rm --network "${project}_proxy" --ip "172.30.24.$1" \
        -v "$PWD/deploy/smoke/check.py:/check.py:ro" -v "$work/caddy-ca.crt:/ca.crt:ro" \
        --user "$(id -u):$(id -g)" "myway/backend:$project" \
        python /check.py rate --ca /ca.crt --attempts "$2" --family "$3"
done

# Preserve one future deletion and make the other due, then run both maintenance commands.
sql "UPDATE users SET deletion_due_at=now()+interval '1 day' WHERE email_normalized='cp2-a@example.com'"
compose exec -T api python -m app.commands.auth cleanup
compose exec -T api python -m app.commands.auth purge-deleted-accounts
test "$(sql "SELECT count(*) FROM users WHERE email_normalized IN ('cp2-a@example.com','cp2-b@example.com')")" = 2
sql "UPDATE users SET deletion_due_at=now()-interval '1 second' WHERE email_normalized='cp2-b@example.com'"
compose exec -T api python -m app.commands.auth purge-deleted-accounts
test "$(sql "SELECT count(*) FROM users WHERE email_normalized='cp2-b@example.com'")" = 0
test "$(sql "SELECT count(*) FROM entitlement_grants WHERE user_id=$other_id")" = 0
test "$(sql "SELECT count(*) FROM users WHERE email_normalized='cp2-a@example.com' AND deletion_due_at>now()")" = 1
sql "UPDATE users SET deletion_due_at=NULL WHERE email_normalized='cp2-a@example.com'"

compose stop db
check unavailable-db
legacy_db=false
compose up -d --wait --force-recreate db
check_hardened_hba
compose up -d --wait --force-recreate --no-build api caddy
check persist
compose stop api
check unavailable-api
compose up -d --wait --no-build api

python3 scripts/backup_restore.py backup "$work/backups" --production-env "$env_file" --project-name "$project"
set -- "$work"/backups/myway-*
python3 scripts/backup_restore.py restore-test "$1" --postgres-image "$(compose config --images db)"
printf 'Production Compose smoke passed. Synthetic evidence: %s\n' "$work"
