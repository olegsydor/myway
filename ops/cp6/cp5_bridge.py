"""One-way CP5 status projection. Only numeric allowlisted fields leave this process."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time

SLOT = 14400
NAMES = {'last_attempt_slot_seconds','last_attempt_start_seconds','last_verified_snapshot_seconds',
         'last_verified_upload_seconds','failed','running','success'}
OUTPUT = {'failed_seconds','missed_seconds','verified_snapshot_seconds','observed_seconds','last_attempt_slot_seconds'}
DEST = Path('/var/lib/myway/metrics/backup.prom')
SOURCE = Path('/var/lib/myway-backup/backup.prom')


def parse(data, now):
    fields = {}
    for line in data.splitlines():
        match = re.fullmatch(r'myway_backup_([a-z_]+) ([0-9]{1,12})',line)
        if not match or match[1] not in NAMES or match[1] in fields:
            raise ValueError('unexpected CP5 metric')
        fields[match[1]]=int(match[2])
    if set(fields)!=NAMES or sum(fields[k] for k in ('failed','running','success'))!=1:
        raise ValueError('incomplete CP5 status')
    start = fields['last_attempt_start_seconds']
    slot = fields['last_attempt_slot_seconds']
    snap = fields['last_verified_snapshot_seconds']
    end = fields['last_verified_upload_seconds']
    if not (0 < slot == start//SLOT*SLOT <= start <= now and 0 <= snap <= end <= now and bool(snap)==bool(end)):
        raise ValueError('invalid timestamps')
    if fields['success'] and not start <= snap <= end:
        raise ValueError('unverified success')
    return fields


def project(f, now, last_failure=0, last_missed=0):
    start=f['last_attempt_start_seconds']
    slot=f['last_attempt_slot_seconds']
    due=(now-300)//SLOT*SLOT
    if f['failed'] or (f['running'] and now-start>=1500):
        last_failure=now
    if slot<due:
        last_missed=now
    return dict(failed_seconds=last_failure, missed_seconds=last_missed,
                verified_snapshot_seconds=f['last_verified_snapshot_seconds'],
                observed_seconds=now,last_attempt_slot_seconds=slot)


def history(now):
    # Overlapping window retains a short failed run even if a retry already succeeded.
    p = subprocess.run(['journalctl','-u','myway-backup.service','--since','@'+str(now-3600),
                        '--until','@'+str(now+1),'-o','json','--no-pager','-n','500'],
                       capture_output=True,check=True,timeout=10)
    failure=missed=0
    first={}
    for row in p.stdout.splitlines():
        event=json.loads(row)
        ts=int(event['__REALTIME_TIMESTAMP'])//1000000
        msg=event.get('MESSAGE','')
        if not isinstance(msg,str):
            continue
        if event.get('UNIT_RESULT') in ('failed','exit-code','timeout','signal','oom-kill','core-dump','resources','watchdog','protocol','start-limit-hit') or msg.startswith('myway-backup.service: Failed with result'):
            failure=max(failure,ts)
        if msg.startswith('{'):
            try:
                item=json.loads(msg)
            except ValueError:
                continue
            if not isinstance(item,dict):
                continue
            if item.get('result')=='failed':
                failure=max(failure,ts)
            slot,start=item.get('slot'),item.get('start')
            if item.get('result')=='running' and type(slot)==type(start)==int and start//SLOT*SLOT==slot:
                first[slot]=min(first.get(slot,start),start)
    for slot,start in first.items():
        if slot+300 < start and now-3600<=slot:
            missed=max(missed,slot+300)
    return failure,missed


def write(data, dest=DEST, prefix='myway_backup_'):
    if set(data)!=OUTPUT or any(type(v)!=int or v<0 for v in data.values()):
        raise ValueError('invalid projection')
    if prefix not in ('myway_backup_', 'myway_drill_backup_'):
        raise ValueError('unexpected prefix')
    with tempfile.NamedTemporaryFile(dir=dest.parent,mode='w',delete=False) as f:
        path=Path(f.name)
        try:
            for key in sorted(data):
                f.write(f'{prefix}{key} {data[key]}\n')
            f.flush()
            os.fchmod(f.fileno(),0o644)
            os.fsync(f.fileno())
            os.replace(path,dest)
        finally:
            path.unlink(missing_ok=True)


def main():
    now=int(time.time())
    if not SOURCE.is_file() or SOURCE.is_symlink() or SOURCE.stat().st_size>2048:
        raise ValueError('CP5 unavailable')
    f=parse(SOURCE.read_text(),now)
    failure,missed=history(now)
    if DEST.is_file():
        for line in DEST.read_text().splitlines():
            if line.startswith('myway_backup_missed_seconds '):
                missed=max(missed,int(line.split()[1]))
            if line.startswith('myway_backup_failed_seconds '):
                failure=max(failure,int(line.split()[1]))
    write(project(f,now,failure,missed))


if __name__=='__main__':
    try:
        main()
    except Exception:
        raise SystemExit('CP5 projection unavailable. Check source and journal locally.')
