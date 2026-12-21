#!/bin/bash
set -Eeuo pipefail
umask 077
export LC_ALL=C
[[ $EUID == 0 && $(hostname -s) == myway-01 ]]
exec 9>>/run/lock/myway-cp6.lock
flock -n 9
src=/var/lib/myway-backup/backup.prom
if [[ ! -f $src || -L $src ]] || ! systemctl is-active --quiet myway-backup.timer; then
    echo 'WAIT CP5 | backup.prom or active timer missing | no configuration changes'
    exit 0
fi
conf=/etc/myway-alloy
unit=/etc/systemd/system/myway-backup-metrics
dest=/var/lib/myway/metrics/backup.prom
for path in "$dest" "$conf/cp5_bridge.py" "$unit.service" "$unit.timer"; do
    [[ ! -e "$path" && ! -L "$path" ]] || { echo "STOP: existing $path"; exit 1; }
done
systemctl is-enabled --quiet myway-backup.timer
systemctl is-active --quiet myway-alloy.service
[[ $(realpath -e /var/lib/myway/metrics) == /var/lib/myway/metrics ]]
[[ $(stat -c %u /var/lib/myway/metrics) == 0 ]]
if runuser -u alloy -- test -w /var/lib/myway/metrics; then exit 1; fi
echo "341cc1226d68a8b92beb7446e47d969bf2c8d85dd8b3e442f050c0a4dda802d1  $conf/config.alloy" | sha256sum -c -
METRICS_URL=https://example.invalid/api/prom/push METRICS_USER=12345 METRICS_TOKEN=synthetic /usr/local/bin/myway-alloy validate config-cp5.alloy
python3 -B - <<'PY'
import cp5_bridge as c,time
f=c.parse(c.SOURCE.read_text(),int(time.time()))
if not f['last_verified_snapshot_seconds']: raise SystemExit('WAIT CP5 | no verified snapshot')
print('CP5 status contract PASS')
PY
cp "$conf/config.alloy" original.alloy
changed=0
rollback() {
  rc=$?
  trap - EXIT HUP INT TERM
  if (( rc )); then
    set +e
    echo 'CP6 projection rollback'
    systemctl disable --now myway-backup-metrics.timer
    systemctl stop myway-backup-metrics.service
    if (( changed )); then
      install -m 0644 original.alloy "$conf/config.alloy"
      systemctl restart myway-alloy.service
    fi
    rm -f -- "$unit.timer" "$unit.service" "$conf/cp5_bridge.py" "$dest"
    systemctl daemon-reload
    systemctl is-active myway-alloy.service
  fi
  exit "$rc"
}
trap rollback EXIT
trap 'exit 130' HUP INT TERM
install -m 0600 cp5_bridge.py "$conf/cp5_bridge.py"
install -m 0644 myway-backup-metrics.{timer,service} /etc/systemd/system/
systemctl daemon-reload
systemctl start myway-backup-metrics.service
runuser -u alloy -- test -r "$dest"
test "$(wc -l < "$dest")" = 5
first=$(awk '$1=="myway_backup_observed_seconds"{print $2}' "$dest")
changed=1
install -m 0644 config-cp5.alloy "$conf/config.alloy"
systemctl restart myway-alloy.service
systemctl enable --now myway-backup-metrics.timer
for n in {1..30}; do
    sleep 5
    if curl --max-time 3 -fsS --noproxy '*' http://127.0.0.1:12345/metrics 2>/dev/null | awk '
      /^prometheus_remote_storage_samples_total[{ ]/ {sent+=$2}
      /^prometheus_remote_storage_samples_failed_total[{ ]/ {failed+=$2}
      END {exit !(sent>0 && failed==0)}'; then
      if ((n>=15)); then break; fi
    fi
    if ((n==30)); then exit 1; fi
done
systemctl is-active --quiet myway-backup-metrics.timer
systemctl is-active --quiet myway-alloy.service
last=$(awk '$1=="myway_backup_observed_seconds"{print $2}' "$dest")
(( last > first && $(date +%s) - last < 90 ))
systemctl is-active --quiet myway-backup.timer
TZ=UTC systemctl show myway-backup.timer -p NextElapseUSecRealtime
awk '/^myway_backup_[a-z_]+_seconds [0-9]+$/ {print}' "$dest"
echo 'CP6 BRIDGE PASS | check five Cloud gauges before enabling backup alerts'
