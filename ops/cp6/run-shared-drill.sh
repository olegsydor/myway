#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
[[ ${1:-} == --cloud-rules-verified ]] || { echo 'STOP: verify five live gauges and five active Grafana rules first'; exit 1; }
payload=$(base64 <cp56_drill.py | tr -d '\r\n')
bridge=$(shasum -a 256 cp5_bridge.py | awk '{print $1}')
conf=$(shasum -a 256 config-cp5.alloy | awk '{print $1}')
[[ $payload =~ ^[A-Za-z0-9+/=]+$ && $bridge =~ ^[a-f0-9]{64}$ && $conf =~ ^[a-f0-9]{64}$ ]]
remote=$(cat <<'END'
set -eu
[[ $(hostname -s) == myway-01 ]]
echo "BRIDGE_HASH  /etc/myway-alloy/cp5_bridge.py" | sha256sum -c -
echo "CONFIG_HASH  /etc/myway-alloy/config.alloy" | sha256sum -c -
for u in myway-backup.timer myway-backup-metrics.timer myway-alloy.service; do systemctl is-active --quiet "$u"; done
file=/var/lib/myway/metrics/cp56-20261221.prom
[[ ! -e $file && ! -L $file ]]
unit=myway-cp56-20261221
if journalctl -u "$unit.service" --no-pager -o cat | grep -q "^cp56-20261221 baseline "; then echo "STOP already started"; exit 1; fi
systemd-run --unit=$unit --collect --property=RuntimeMaxSec=780 --property=MemoryMax=96M --property=CPUQuota=10% --property=PrivateNetwork=yes --property=ProtectSystem=strict --property=ReadWritePaths=/var/lib/myway/metrics --property=InaccessiblePaths=/var/lib/myway-backup --property="ExecStopPost=/usr/bin/rm -f $file" /usr/bin/python3 -I -B -c "import base64; exec(base64.b64decode(\"PAYLOAD\"))"
for n in {1..10}; do
    if [[ -s $file ]]; then break; fi
    sleep 1
done
systemctl is-active --quiet "$unit.service"
[[ $(grep -c "^myway_drill_backup_" "$file") == 5 ]]
journalctl --no-pager -o cat -u "$unit.service" | grep "^cp56-20261221 baseline "
echo CP56-20261221 started. Do not repeat.
date -u
END
)
remote=${remote/BRIDGE_HASH/$bridge}
remote=${remote/CONFIG_HASH/$conf}
ssh -t -o StrictHostKeyChecking=yes -o ConnectTimeout=10 myway "sudo bash -c '${remote/PAYLOAD/$payload}'"
