# Sourced by run.sh. All targets are disposable Compose databases.
db_client() {
    host=$1
    shift
    compose exec -T -e "MYWAY_DB_CLIENT_HOST=$host" db sh -c "$(cat deploy/db-client.sh)" sh "$@"
}

sql() {
    db_client /var/run/postgresql psql -XAt -v ON_ERROR_STOP=1 -c "$1"
}

set_hba() {
    compose exec -T --user postgres db sh -c "$(cat deploy/install-db-hba.sh)" sh "$hba_path" < "$1"
    test "$(sql 'SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL')" = 0
    retained_query "SELECT pg_reload_conf();" t
}

retained_query() {
    previous=$(wc -l < "$work/admin-session.log")
    printf '%s\n' "$1" >&3
    attempt=0
    while [ "$(wc -l < "$work/admin-session.log")" -le "$previous" ]; do
        attempt=$((attempt + 1))
        test "$attempt" -lt 10
        kill -0 "$admin_pid"
        sleep 1
    done
    result=$(tail -1 "$work/admin-session.log")
    test "$result" = "$2"
}

assert_auth_failure() {
    expected=$1
    host=$2
    kind=$3
    if output=$(compose exec -T db sh -ec '
        exec env -i LC_ALL=C PATH="$PATH" PGCONNECT_TIMEOUT=5 PGPASSFILE=/dev/null sh -ec "
            if [ \"\$4\" = wrong ]; then
                PGPASSWORD=deliberately-invalid-smoke-value
                export PGPASSWORD
            fi
            db=\$3
            if [ \"\$4\" = replication ]; then db=\"replication=true dbname=\$3\"; fi
            exec psql -Xw -h \"\$1\" -U \"\$2\" -d \"\$db\" -c \"SELECT 1\"
        " sh "$1" "$POSTGRES_USER" "$POSTGRES_DB" "$2"
    ' sh "$host" "$kind" 2>&1); then
        echo "Unexpected success: $kind on $host" >&2
        return 1
    fi
    if ! printf '%s\n' "$output" | grep -Fq "$expected"; then
        printf 'Expected %s on %s, got: %s\n' "$expected" "$host" "$output" >&2
        return 1
    fi
}

check_hardened_hba() {
    active_hba=$(sql 'SHOW hba_file')
    compose exec -T --user postgres db cat "$active_hba" | cmp - deploy/pg_hba.conf
    test "$(sql "SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL OR auth_method NOT IN ('scram-sha-256', 'reject')")" = 0
    test "$(sql "SELECT count(*) FROM pg_hba_file_rules WHERE auth_method='scram-sha-256'")" = 2
    test "$(sql "SELECT count(*) FROM pg_hba_file_rules WHERE auth_method='reject'")" = 2
    hosts='/var/run/postgresql 127.0.0.1'
    if compose exec -T db sh -c 'grep -q "^00000000000000000000000000000001 " /proc/net/if_inet6'; then
        hosts="$hosts ::1"
    else
        echo "IPv6 loopback unavailable in the database namespace"
    fi
    for address in $hosts; do
        test "$(db_client "$address" psql -XAt -v ON_ERROR_STOP=1 -c 'SELECT 1')" = 1
        assert_auth_failure 'no password supplied' "$address" absent
        assert_auth_failure 'password authentication failed' "$address" wrong
        assert_auth_failure 'pg_hba.conf rejects replication connection' "$address" replication
        printf 'Authenticated SELECT 1 and three authentication denials passed on %s\n' "$address"
    done
}

transition_hba() {
    test "$(sql "SELECT count(*) FROM pg_hba_file_rules WHERE auth_method='trust'")" -gt 0
    address=$(compose exec -T db hostname -i)
    test "$(db_client "$address" psql -XAt -c 'SELECT 1')" = 1
    assert_auth_failure 'no password supplied' "$address" absent
    mkfifo "$work/admin-session.in"
    exec 3<> "$work/admin-session.in"
    db_client "$address" psql -XAt -v ON_ERROR_STOP=1 < "$work/admin-session.in" \
        > "$work/admin-session.log" &
    admin_pid=$!
    retained_query "SELECT current_user;" myway_admin
    retained_query "SELECT pg_backend_pid();" "$(sql "SELECT pid FROM pg_stat_activity
        WHERE usename='myway_admin' AND client_addr IS NOT NULL AND application_name='psql'")"
    retained_backend=$result
    hba_path=$(sql 'SHOW hba_file')
    before=$(sql 'SELECT id, email_normalized FROM users ORDER BY id')
    compose exec -T --user postgres db cat "$hba_path" > "$work/legacy-pg_hba.conf"
    set_hba deploy/pg_hba.conf
    check_hardened_hba
    set_hba "$work/legacy-pg_hba.conf"
    test "$(compose exec -T db sh -c 'exec env -i PATH="$PATH" PGPASSFILE=/dev/null psql -XwAt -U "$POSTGRES_USER" -d "$POSTGRES_DB" -h /var/run/postgresql -c "SELECT 1"')" = 1
    set_hba deploy/pg_hba.conf
    check_hardened_hba
    test "$(sql 'SELECT id, email_normalized FROM users ORDER BY id')" = "$before"
    retained_query "SELECT pg_backend_pid();" "$retained_backend"
    printf '%s\n' '\q' >&3
    exec 3>&-
    wait "$admin_pid"
    echo "Existing volume HBA transition, rollback, reapplication, retained admin connection and account preservation passed"
}
