#!/bin/bash
set +x
set -Eeuo pipefail
umask 077
export LC_ALL=C
die() { echo "STOP: $*" >&2; exit 1; }
[[ $EUID == 0 && $(hostname -s) == myway-01 && -t 0 ]] || die 'expected interactive production session'
exec 9>>/run/lock/myway-cp6.lock
flock -n 9 || die 'another CP6 operation in progress'
unit=myway-alloy.service
mountunit=$(systemd-escape --path --suffix=mount /var/lib/myway-alloy)
envfile=/etc/myway-alloy/cloud.env
drop=/etc/systemd/system/myway-alloy.service.d
dir=/var/lib/myway/metrics
[[ $(systemctl is-enabled "$unit" || :) == disabled ]] || die 'service already enabled or unexpected'
[[ $(systemctl is-active "$unit" || :) == inactive ]] || die 'service not inactive'
[[ ! -e "$envfile" && ! -L "$envfile" ]] || die 'existing credential preserved'
[[ ! -e "$drop" && ! -L "$drop" ]] || die 'existing unit override preserved'
[[ -z $(ss -ltnH 'sport = :12345') ]] || die 'loopback port busy'
sha256sum -c <<'SUMS'
341cc1226d68a8b92beb7446e47d969bf2c8d85dd8b3e442f050c0a4dda802d1  /etc/myway-alloy/config.alloy
d0cbdab11b0f5b271f48b9d00b1a1a3b50923f0250cef5f856669bbff09ea398  /etc/systemd/system/myway-alloy.service
6a45e8b73d4ba1b7fa225606dda91ea35cb4076d4b7b3d918ac3f65d72354e92  /etc/myway-alloy/check-mount.sh
4b6c99d2c688c8a693731217f40d58fa9dcf12eac506df6125a5b2304a2968ab  /usr/local/bin/myway-alloy
SUMS
runuser -u alloy -- curl -fsS --noproxy '*' --max-time 5 http://172.30.24.2:9180/metrics | grep '^caddy_http_request_duration_seconds_count{' | grep 'handler="subroute"' >/dev/null
[[ $(realpath -m "$dir") == "$dir" ]] || die 'unexpected metrics symlink'
if [[ ! -d /var/lib/myway ]]; then mkdir -m 0755 /var/lib/myway; fi
if [[ ! -d "$dir" ]]; then mkdir -m 0755 "$dir"; fi
runuser -u alloy -- test -r "$dir" && runuser -u alloy -- test -x "$dir" || die 'metrics directory inaccessible'
if runuser -u alloy -- test -w "$dir"; then die 'metrics directory writable by collector'; fi
if mountpoint -q /var/lib/myway-alloy; then die 'unexpected active mount'; fi
wrote=0
created=0
started=0
cleanup() {
  local rc=$?
  trap - EXIT INT TERM HUP
  set +e
  unset token
  if (( rc != 0 )); then
    echo 'Activation incomplete. Stopping CP6 only.'
    if (( started )); then systemctl disable --now "$unit"; fi
    if systemctl is-active --quiet "$unit"; then echo 'Check Alloy manually'; exit 1; fi
    systemctl stop "$mountunit"
    if (( wrote )); then rm -f -- "$envfile"; fi
    if (( created )); then
      rm -f -- "$drop/10-wal.conf"
      rmdir "$drop"
      systemctl daemon-reload
    fi
    systemctl reset-failed "$unit" 2>/dev/null || :
  fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP
systemctl start "$mountunit"
sh /etc/myway-alloy/check-mount.sh
mkdir -m 0755 "$drop"
created=1
cat >"$drop/10-wal.conf" <<'DROP'
[Service]
ReadWritePaths=/var/lib/myway-alloy/data
ExecStartPre=/usr/bin/test -w /var/lib/myway-alloy/data
LimitCORE=0
DROP
chmod 0644 "$drop/10-wal.conf"
systemctl daemon-reload
[[ $(systemctl show "$unit" -p ReadWritePaths --value) == /var/lib/myway-alloy/data ]] || die 'write exception not loaded'
echo 'Target verified. Paste only the Grafana Cloud metrics:write token.'
IFS= read -rs -p 'Grafana token (hidden): ' token </dev/tty
echo
[[ "$token" =~ ^glc_[a-zA-Z0-9_+/=-]{30,2048}$ ]] || die 'unexpected token format'
set -C
printf 'METRICS_URL=https://prometheus-prod-72-prod-eu-west-4.grafana.net/api/prom/push\nMETRICS_USER=3862895\nMETRICS_TOKEN=%s\n' "$token" >"$envfile"
unset token
set +C
wrote=1
[[ $(stat -c '%u:%g:%a' "$envfile") == 0:0:600 ]] || die 'credential permissions'
since=$(date +%s)
started=1
systemctl start "$unit"
echo 'Waiting for metrics delivery (up to 120 seconds)'
for n in {1..24}; do
  sleep 5
  systemctl is-active --quiet "$unit" || die 'service inactive'
  if curl -fsS --max-time 3 --noproxy '*' http://127.0.0.1:12345/metrics 2>/dev/null | awk '
  /^prometheus_remote_storage_samples_total[{ ]/ {sent+=$2}
  /^prometheus_remote_storage_samples_failed_total[{ ]/ {failed+=$2}
  END {printf "Sent=%d Failed=%d\n",sent,failed; exit !(sent>0 && failed==0)}'; then
    if (( n >= 14 )); then break; fi
  fi
  if (( n == 24 )); then die 'no confirmed remote write'; fi
done
curl --max-time 4 -fsS --noproxy '*' http://127.0.0.1:12345/-/ready >/dev/null
[[ $(ss -ltnH 'sport = :12345' | awk '{print $4}') == '127.0.0.1:12345' ]] || die 'unexpected bind'
[[ $(systemctl show "$unit" -p NRestarts --value) == 0 ]] || die 'unexpected restarts'
systemctl show "$unit" -p MemoryCurrent -p MemoryPeak -p MemoryMax -p CPUUsageNSec -p CPUQuotaPerSecUSec -p TasksCurrent -p NRestarts
df -h /var/lib/myway-alloy
journalctl -u "$unit" --since "@$since" --no-pager -o cat | python3 -c '
import sys
log=sys.stdin.buffer.read()
token=open("/etc/myway-alloy/cloud.env","rb").read().split(b"METRICS_TOKEN=")[1].strip()
if token in log or b"cp6_search_" in log or b"cp6_password_" in log:
    sys.exit("Private marker detected. Revoke token and investigate locally.")
print("Local journal token check PASS")
'
systemctl enable "$unit"
systemctl is-active --quiet "$unit"
echo 'CP6 ALLOY ACTIVE | enabled | remote write observed | verify Cloud series next'
