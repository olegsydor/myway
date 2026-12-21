#!/bin/bash
set -eu
left=$((1797864200 - $(date +%s)))
if (( left > 0 && left <= 780 )); then
    echo "Waiting $left seconds for automatic cleanup before read-only verification"
    sleep "$left"
fi
ssh -t -o StrictHostKeyChecking=yes -o ConnectTimeout=10 myway "sudo bash -euc '
[[ \$(hostname -s) == myway-01 ]]
date -u
journalctl --no-pager -o cat _SYSTEMD_INVOCATION_ID=aa2aae8195004b08939d42792917b536 | grep \"^cp56-20261221 \"
if systemctl is-active --quiet myway-cp56-20261221.service; then echo WAIT; exit 1; fi
file=/var/lib/myway/metrics/cp56-20261221.prom
[[ ! -e \$file && ! -L \$file ]]
for u in myway-backup.timer myway-backup-metrics.timer myway-alloy.service; do systemctl is-active --quiet \"\$u\"; done
TZ=UTC systemctl show myway-backup.timer -p NextElapseUSecRealtime
echo CP56 CLEANUP PASS
'"
