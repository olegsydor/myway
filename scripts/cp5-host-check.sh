#!/bin/bash
# Operator Mac -> production. No transfer of backup credentials or changes to services.
set -euo pipefail
remote=$(cat <<'REMOTE'
set -euo pipefail
export LC_ALL=C
echo "Target: $(hostname -s)"
[[ "$(hostname -s)" == myway-01 ]] || { echo "STOP unexpected host"; exit 1; }
sudo -v
echo "===== CP5 HOST INVENTORY ====="
date -u +%FT%TZ
uname -m
timedatectl show -p NTPSynchronized
/usr/bin/python3 --version
readlink -e /opt/myway/current
df -h /run /var/lib
grep "^MemAvailable:" /proc/meminfo
for tool in aws age; do
    path=$(command -v "$tool" || true)
    if [[ -z "$path" ]]; then echo "$tool: missing"; continue; fi
    echo "$tool: $path"
    if [[ "$tool" = age ]]; then sha256sum "$path"; else "$path" --version; fi
done
for item in /etc/myway/backup.json /etc/myway-backup /opt/myway-backup /var/lib/myway-backup /opt/myway/current/deploy/db-client.sh; do
    if sudo test -e "$item"; then sudo stat -c "%n %U:%G %a" "$item"; else echo "$item absent"; fi
done
for unit in myway-backup.timer myway-backup.service myway-alloy.service; do
    echo "$unit"
    systemctl show -p LoadState -p ActiveState "$unit" || true
done
sudo docker inspect --format "{{.State.Status}} {{.Config.Image}}" myway-prod-db-1
sudo docker exec myway-prod-db-1 pg_dump --version
for host in api.backblazeb2.com s3.eu-central-003.backblazeb2.com; do
    curl -q -sS -o /dev/null --max-time 12 -w "$host HTTPS %{http_code}\n" "https://$host/"
done
echo "===== CP5 HOST INVENTORY COMPLETE ====="
REMOTE
)
[[ "$remote" != *"'"* ]]
ssh -o StrictHostKeyChecking=yes -o ConnectTimeout=10 -t myway "bash -c '$remote'"
