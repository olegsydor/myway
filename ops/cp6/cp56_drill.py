"""Controlled CP5/6 stream. Never opens the production backup source."""
import runpy
import time
from pathlib import Path

FILE=Path('/var/lib/myway/metrics/cp56-20261221.prom')

def fixture(b,now,fault):
    slot=now//14400*14400
    start=snap=max(slot,now-10)
    if fault:
        slot=(now-300)//14400*14400-14400
        start=slot+1
        snap=slot-14400
    fields=dict(last_attempt_slot_seconds=slot,last_attempt_start_seconds=start,
                last_verified_snapshot_seconds=snap,last_verified_upload_seconds=snap,
                failed=int(fault),running=0,success=int(not fault))
    data=''.join(f'myway_backup_{k} {v}\n' for k,v in fields.items())
    # Recovery fixture models expiry of the event hold.
    return b['project'](b['parse'](data,now),now)

def main():
    b=runpy.run_path('/etc/myway-alloy/cp5_bridge.py')
    if FILE.exists() or FILE.is_symlink():
        raise SystemExit('Unexpected drill file')
    try:
        for stage,duration in [('baseline',120),('failed+missing+stale',360),('recovered',240)]:
            now=int(time.time())
            values=fixture(b,now,stage=='failed+missing+stale')
            b['write'](values,FILE,'myway_drill_backup_')
            print('cp56-20261221',stage,'utc_epoch',now,'snapshot',values['verified_snapshot_seconds'],
                  'attempt_slot',values['last_attempt_slot_seconds'],flush=True)
            time.sleep(duration)
    finally:
        FILE.unlink(missing_ok=True)
        print('cp56-20261221','cleanup',int(time.time()),flush=True)

if __name__=='__main__':
    main()
