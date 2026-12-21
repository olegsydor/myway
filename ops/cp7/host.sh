set -euo pipefail
date -u
cd /opt/myway/current
cat RELEASE_SHA
test "$(cat RELEASE_SHA)" = 5180368da6cb815d9cc5ca8dda1db9054c25b2af
test -f /etc/myway/cp6-edge/compose.yml
for svc in api db caddy; do
 id=$(docker ps -q --filter label=com.docker.compose.project=myway-prod --filter label=com.docker.compose.service="$svc")
 docker inspect -f '{{.Config.Image}} {{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}} {{.State.StartedAt}} restarts={{.RestartCount}}' "$id"
 case $svc in
 api) docker exec "$id" printenv REGISTRATION_ENABLED | grep -ix false ;;
 db) docker exec -i "$id" sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=4000" psql -XAt -h 127.0.0.1 -U myway_admin -d myway -v ON_ERROR_STOP=1' <<'SQL'
select version_num from alembic_version;
select 'historical CP4 IDs still present',count(*) from users where id in (3,4);
SQL
;;
 caddy) docker inspect -f '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}} rw={{.RW}}{{end}}{{end}}' "$id"
 docker exec "$id" sha256sum /etc/caddy/Caddyfile ;;
 esac
done
systemctl is-active myway-backup.timer myway-backup-metrics.timer myway-alloy.service
systemctl show myway-backup.timer -p NextElapseUSecRealtime
for f in /var/lib/myway-backup/backup.prom /var/lib/myway/metrics/backup.prom; do
 grep -E '^myway_backup_[a-z_]+ [0-9]+$' "$f"
done
date +%s
