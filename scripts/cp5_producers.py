"""Mac operator only. Explicitly create scoped producers, seal locally to the CP5 recipient."""
import base64
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import resource
import subprocess
import sys
import urllib.error
import warnings
from datetime import datetime, timezone

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cp5_b2_retention as b2
import cp5_backup as backup

BASE = Path.home() / 'MyWay-Operations/stage-24/cp5'
OUT = BASE / 'cp5.4-producers-01'
ARCHIVE = BASE / 'cp5.3/tools/age-v1.4.0-linux-amd64.tar.gz'
IMAGE = 'ubuntu@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b'
PIN = '63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd'
PUB_HASH = 'd201cc2c2926cf4062ba61ef40b7f899220d8485d04a928bd8e0feefabfd416a'
AUTH = 'https://api.backblazeb2.com/b2api/v4/b2_authorize_account'
require = b2.require


def specs():
    return {bid: dict(bucketIds=[bid], namePrefix=backup.PREFIX,
                      capabilities=sorted(backup.CAPS), keyName=name+'-producer')
            for bid, (name, _) in b2.TARGETS.items()}


def seal(pub, obj):
    cmd = ['docker','run','--rm','-i','--pull=never','--platform','linux/amd64',
           '--network','none','--read-only','--cap-drop','ALL','--log-driver','none',
           '--security-opt=no-new-privileges','--ulimit','core=0','--user','1000:1000',
           '--tmpfs','/work:rw,exec,nosuid,nodev,size=64m,mode=1777',
           '--mount',f'type=bind,src={ARCHIVE},dst=/tool.tar.gz,readonly',IMAGE,
           'bash','-ceu',"""
           umask 077
           mkdir /work/bin
           cd /work/bin
           tar -xzf /tool.tar.gz age/age
           echo "$1  age/age" | sha256sum -c - >/dev/null
           exec age/age -r "$2"
           """,'seal',backup.AGE_SHA,pub]
    result = subprocess.run(cmd, input=json.dumps(obj).encode(), stdout=subprocess.PIPE,
                            timeout=90, check=True)
    require(result.stdout.startswith(b'age-encryption.org/v1\n'), 'invalid age output')
    return result.stdout


def save(path, blob):
    with path.open('xb') as f:
        f.write(blob)
        f.flush()
        os.fsync(f.fileno())


def preflight(account, call):
    names = {s['keyName'] for s in specs().values()}
    query = dict(accountId=account, maxKeyCount=100)
    for _ in range(100):
        page = call('b2_list_keys', query)
        require(not any(k['keyName'] in names for k in page['keys']), 'producer name already exists')
        if not page['nextApplicationKeyId']:
            break
        query['startApplicationKeyId'] = page['nextApplicationKeyId']
    else:
        raise ValueError('incomplete inventory')
    for bid in specs():
        rows = call('b2_list_buckets', dict(accountId=account,bucketId=bid))['buckets']
        require(len(rows)==1 and b2.inspect(rows[0],account,bid)[1] is None, 'unexpected default')


def provision(account, call, pub, out):
    out.mkdir(mode=0o700)
    config = dict(recipient=pub, tiers={})
    receipt = {}
    for bid, spec in specs().items():
        name, days = b2.TARGETS[bid]
        print('Creating', spec['keyName'], flush=True)
        row = call('b2_create_key', dict(accountId=account, **spec))
        keyid = row['applicationKeyId']
        require(keyid and keyid != account and row['applicationKey'], 'invalid key')
        cfg = dict(account=account,bucket=name,bucket_id=bid,id=keyid,secret=row['applicationKey'])
        config['tiers'][str(days)] = cfg
        # Preserve partial results before verification. Never deploy an incomplete file.
        save(out/f'pending-{days}.age', seal(pub,config))
        require(row['accountId']==account and row['bucketIds']==[bid] and
                row['keyName']==spec['keyName'] and row['namePrefix']==backup.PREFIX and
                sorted(row['capabilities'])==spec['capabilities'] and
                row['expirationTimestamp'] is None, 'creation scope mismatch')
        backup.authorize(cfg)
        receipt[name] = dict(keyName=spec['keyName'], prefix=backup.PREFIX,
                             capabilities=spec['capabilities'],verified=datetime.now(timezone.utc).isoformat())
        print(name, 'scope PASS', flush=True)
    require(len({c['id'] for c in config['tiers'].values()})==3, 'duplicate producer')
    blob = (out/'pending-90.age').read_bytes()
    receipt['sha256'] = hashlib.sha256(blob).hexdigest()
    save(out/'receipt.json',json.dumps(receipt,indent=2).encode())
    (out/'pending-90.age').rename(out/'backup.json.age')
    for d in (7,30):
        (out/f'pending-{d}.age').unlink()
    print('B2 PRODUCERS 3/3 PASS')


def main():
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE,(0,0))
    warnings.simplefilter('error',getpass.GetPassWarning)
    require(sys.argv[1:]==['--create'] and sys.stdin.isatty(), 'use --create in a private terminal')
    require(not OUT.exists(), 'local run exists, reconcile first')
    raw = (BASE/'cp5.3/myway-backup-key-001/recipient.txt').read_bytes()
    require(hashlib.sha256(raw).hexdigest()==PUB_HASH and backup.digest(ARCHIVE)==PIN,'tool or recipient mismatch')
    pub = raw.decode().strip()
    seal(pub,dict(test=True))
    key = getpass.getpass('B2 administrative key ID (hidden): ')
    secret = getpass.getpass('B2 administrative application key (hidden): ')
    require(key and secret,'missing credentials')
    auth = 'Basic '+base64.b64encode((key+':'+secret).encode()).decode()
    data = b2.request(AUTH,auth)
    api = data['apiInfo']['storageApi']
    require(api['s3ApiUrl']==backup.URL and re.fullmatch(r'https://api[0-9]+\.backblazeb2\.com',api['apiUrl']),
            'unexpected region or endpoint')
    require({'listKeys','writeKeys','listBuckets','readBucketRetentions','readBucketEncryption'}
            <= set(api['allowed']['capabilities']), 'insufficient administrative scope')

    def call(method,body):
        return b2.request(api['apiUrl']+'/b2api/v4/'+method,data['authorizationToken'],body)
    preflight(data['accountId'],call)
    provision(data['accountId'],call,pub,OUT)


if __name__=='__main__':
    try:
        main()
    except urllib.error.HTTPError as err:
        sys.exit(f'STOP HTTP {err.code}. Do not retry before reconciliation.')
    except Exception as err:
        reason = str(err) if type(err) is ValueError else type(err).__name__
        sys.exit('STOP '+reason+'. Preserve local files. Do not retry before reconciliation.')
