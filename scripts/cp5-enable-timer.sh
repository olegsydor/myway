#!/bin/bash
# On operator Mac. Activate the installed timer without invoking a duplicate manual backup.
set -euo pipefail
cmd=$(cat <<'LINUX'
set -euo pipefail
export LC_ALL=C
[[ $(hostname -s) == myway-01 && $(id -un) == mywayadmin ]]
[[ $(timedatectl show -p NTPSynchronized --value) == yes ]]
sudo -v
cd /etc/systemd/system
echo "81c0bf00c8d266dd00f0725ff1d9cdaee5712256ec45eadf624dadd7843df06e  myway-backup.service
84b5dcba6272e98ca063cb47619970272a5eb94e79c3d6fee6fd1b50182682fa  myway-backup.timer
700e4d217c9ee64d51c5e7cb5b4490365979d09071b4896a2b4f85b2b52d8c82  /opt/myway-backup/scripts/cp5_backup.py" | sudo sha256sum -c -
for unit in myway-backup.service myway-backup.timer; do
    [[ $(systemctl show "$unit" -p FragmentPath --value) == /etc/systemd/system/"$unit" ]]
    [[ -z $(systemctl show "$unit" -p DropInPaths --value) ]]
    [[ $(systemctl show "$unit" -p NeedDaemonReload --value) == no ]]
done
sudo test ! -e /var/lib/myway-backup/archive.age
sudo /usr/bin/python3 -IB - <<PY
import json,sys,time
with open("/var/lib/myway-backup/status.json") as fp:
    state=json.load(fp)
v=state["verified"]
if state["result"] != "success" or state["attempt_version"] != v["version"] or v["bytes"] < 257:
    sys.exit("STOP: last backup not confirmed")
print("Last verified snapshot age (s):", int(time.time())-v["snapshot"])
PY
sudo systemctl enable --now myway-backup.timer
systemctl is-enabled myway-backup.timer
systemctl is-active myway-backup.timer
systemctl show myway-backup.timer -p NextElapseUSecRealtime -p LastTriggerUSec -p Persistent -p TimersCalendar
[[ -n $(systemctl show myway-backup.timer -p NextElapseUSecRealtime --value) ]]
echo "CP5 TIMER ACTIVE"
LINUX
)
[[ "$cmd" != *"'"* ]]
ssh -o StrictHostKeyChecking=yes -o ConnectTimeout=10 -t myway "bash -c '$cmd'"
