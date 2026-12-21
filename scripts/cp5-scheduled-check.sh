#!/bin/bash
# Mac operator. Read existing evidence only. No service starts or changes.
set -euo pipefail
umask 077
base="$HOME/MyWay-Operations/stage-24/cp5"
cd "$base"
slot=1797868800
if (( $(date +%s) < slot )); then
    echo "Pending: first slot 2026-12-21 16:00 UTC. Check at 16:05 UTC."
    exit 2
fi
cmd=$(cat <<'LINUX'
set -euo pipefail
export LC_ALL=C TZ=UTC
[[ $(hostname -s) == myway-01 && $(id -un) == mywayadmin ]]
systemctl is-enabled myway-backup.timer
systemctl is-active myway-backup.timer
systemctl show myway-backup.timer -p LastTriggerUSec -p NextElapseUSecRealtime
systemctl show myway-backup.service -p Result -p ExecMainStatus -p ActiveState
trigger=$(systemctl show myway-backup.timer -p LastTriggerUSec --value)
[[ -n "$trigger" && "$trigger" != n/a ]] || { echo "STOP no timer trigger"; exit 1; }
epoch=$(date -d "$trigger" +%s)
sudo -v
sudo /usr/bin/python3 -IB - "$epoch" <<PY
import json,time,sys,datetime
from pathlib import Path
def require(ok,label):
    if not ok:
        sys.exit("STOP "+label)
root=Path("/var/lib/myway-backup")
state=json.loads((root/"status.json").read_text())
slot=state["slot"]
now=int(time.time())
trigger=int(sys.argv[1])
print("Slot",slot,"result",state["result"],"phase",state["phase"])
require(slot>=1797868800 and slot==now//14400*14400,"missing current slot")
require(slot<=trigger<=state["start"]<slot+300,"timer or start outside 5 minutes")
require(state["result"]=="success" and state["phase"]=="complete","backup incomplete")
v=state["verified"]
require(v["version"]==state["attempt_version"] and v["key"]==state["attempt_key"],"version")
require(state["start"]<=v["snapshot"]<=v["finished"]<=now and now-v["snapshot"]<=21600,"freshness")
require(not (root/"archive.age").exists(),"staging cleanup")
metrics=dict(line.split() for line in (root/"backup.prom").read_text().splitlines())
expected=dict(last_attempt_slot_seconds=slot,last_attempt_start_seconds=state["start"],
              last_verified_snapshot_seconds=v["snapshot"],last_verified_upload_seconds=v["finished"],
              success=1,failed=0,running=0)
require(metrics=={"myway_backup_"+k:str(val) for k,val in expected.items()},"CP6 metrics")
print("Snapshot age (s)",now-v["snapshot"],"duration (s)",v["finished"]-state["start"])
print("CP5_RECEIPT "+json.dumps({k:v[k] for k in ("bucket","key","version","bytes","sha256","until","snapshot","finished","release")}))
PY
[[ $(systemctl show myway-backup.service -p Result --value) == success ]]
[[ $(systemctl show myway-backup.service -p ActiveState --value) == inactive ]]
echo "CP5 SCHEDULED BACKUP AND LOCAL METRICS PASS"
LINUX
)
[[ "$cmd" != *"'"* ]]
tmp=$(mktemp "$base/.scheduled.XXXXXXXX")
trap 'rm -f "$tmp"' EXIT
ssh -o StrictHostKeyChecking=yes -o ConnectTimeout=10 -t myway "bash -c '$cmd'" | tee "$tmp"
python3 -IB - "$tmp" <<'PY'
import sys,json
from pathlib import Path
lines=Path(sys.argv[1]).read_text().splitlines()
raw,=[line[len("CP5_RECEIPT "):] for line in lines if line.startswith("CP5_RECEIPT ")]
v=json.loads(raw)
path=Path("scheduled-%d.json"%v["snapshot"])
if path.exists():
    if json.loads(path.read_text())!=v:
        sys.exit("STOP receipt conflict")
else:
    with path.open("x") as f:
        json.dump(v,f,indent=2)
print("Mac receipt",path)
PY
