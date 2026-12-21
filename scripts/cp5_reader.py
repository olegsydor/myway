"""Mac operator: create one B2 recovery reader and verify a pinned encrypted snapshot."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import resource
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cp5_b2_retention as b2
import cp5_producers as ops
import cp5_backup as backup

require = b2.require
NAME = 'myway-prod-recovery-reader-01'
OUT = ops.BASE / 'cp5.4-reader-01'
CAPS = ['listFiles', 'readFileRetentions', 'readFiles']
PREFIX = 'postgres/'
FIRST = {
    'bucket': 'myway-prod-intraday-01',
    'bucket_id': 'a5404e09ca149d8ba6280116',
    'key': 'postgres/1797860666-761f3a5ad12c46ffaa6a37588040ffb2.dump.age',
    'version': '4_za5404e09ca149d8ba6280116_f10486b77f11f9158_d20261221_m134426_c003_v0312033_t0035_u01797860666632',
    'sha256': '1cd40ab4e910d12574d22c2f44f3797d90eac06f7995dd434b0839b2c294b620',
    'bytes': 63600, 'snapshot': 1797860666, 'release': '5180368', 'until_ms': 1798465466632,
}


def spec():
    return dict(keyName=NAME, bucketIds=sorted(b2.TARGETS), namePrefix=PREFIX, capabilities=CAPS)


def preflight(account, call):
    query = dict(accountId=account, maxKeyCount=100)
    for _ in range(100):
        page = call('b2_list_keys',query)
        require(all(k['keyName'] != NAME for k in page['keys']), 'reader already exists')
        if not page['nextApplicationKeyId']:
            return
        query['startApplicationKeyId'] = page['nextApplicationKeyId']
    raise ValueError('incomplete key listing')


def check_scope(cfg, data):
    api = data['apiInfo']['storageApi']
    allowed = api['allowed']
    require(cfg['account'] == data['accountId'] != cfg['id'], 'wrong account')
    require(api['s3ApiUrl']==backup.URL and re.fullmatch(r'https://api[0-9]+\.backblazeb2\.com',api['apiUrl'])
            and re.fullmatch(r'https://f[0-9]+\.backblazeb2\.com',api['downloadUrl']), 'wrong endpoint')
    require(sorted(allowed['capabilities']) == CAPS and allowed['namePrefix']==PREFIX, 'wrong scope')
    require(sorted((r['id'],r['name']) for r in allowed['buckets']) ==
            sorted((bid,name) for bid,(name,_) in b2.TARGETS.items()), 'wrong buckets')
    require(data['applicationKeyExpirationTimestamp'] is None, 'unexpected expiry')


def session(cfg):
    token=base64.b64encode((cfg['id']+':'+cfg['secret']).encode()).decode()
    data=b2.request(ops.AUTH,'Basic '+token)
    check_scope(cfg,data)
    return data['apiInfo']['storageApi'],data['authorizationToken']


def discover(api,token,receipt):
    # No account administrator credentials in this request.
    for bid,(name,_) in b2.TARGETS.items():
        target = bid == receipt['bucket_id']
        query = dict(bucketId=bid,prefix=receipt['key'] if target else PREFIX,maxFileCount=100)
        for _ in range(100):
            page=b2.request(api['apiUrl']+'/b2api/v4/b2_list_file_versions',token,query)
            if not target:
                break
            versions=[v for v in page['files'] if v['fileId']==receipt['version']]
            if versions:
                v=versions[0]
                require(v['action']=='upload' and v['bucketId']==bid and v['fileName']==receipt['key']
                        and v['contentLength']==receipt['bytes'], 'version metadata mismatch')
                break
            require(page['nextFileName'] and page['nextFileId'], 'pinned version absent')
            query.update(startFileName=page['nextFileName'],startFileId=page['nextFileId'])
        else:
            raise ValueError('version listing incomplete')
        print(name,'Reader list PASS')


def download(api,token,r,path):
    require(r['bucket_id'] in b2.TARGETS and b2.TARGETS[r['bucket_id']][0]==r['bucket'], 'unapproved bucket')
    require(0 < r['bytes'] <= backup.LIMIT, 'size limit')
    url=api['downloadUrl']+'/b2api/v4/b2_download_file_by_id?'+urllib.parse.urlencode({'fileId':r['version']})
    client=urllib.request.build_opener(urllib.request.ProxyHandler({}),b2.NoRedirect())
    req=urllib.request.Request(url,headers={'Authorization':token})
    h=hashlib.sha256()
    with client.open(req,timeout=90) as response:
        hdr=response.headers
        require(response.status==200 and hdr['X-Bz-File-Id']==r['version'] and
                urllib.parse.unquote(hdr['X-Bz-File-Name'])==r['key'] and
                int(hdr['Content-Length'])==r['bytes'],'incorrect download')
        require(hdr['X-Bz-File-Retention-Mode']=='governance' and
                int(hdr['X-Bz-File-Retention-Retain-Until-Timestamp'])==r['until_ms'],'retention mismatch')
        with path.open('xb') as out:
            try:
                for block in iter(lambda:response.read(1024**2),b''):
                    require(out.tell()+len(block)<=r['bytes'],'oversize')
                    out.write(block)
                    h.update(block)
                require(out.tell()==r['bytes'] and h.hexdigest()==r['sha256'],'ciphertext mismatch')
                out.flush()
                os.fsync(out.fileno())
            except BaseException:
                path.unlink(missing_ok=True)
                raise


def create(pub,out):
    account,call=b2.admin({'listKeys','writeKeys'})
    preflight(account,call)
    out.mkdir(mode=0o700)
    print('Creating',NAME,flush=True)
    row=call('b2_create_key',dict(accountId=account,**spec()))
    cfg=dict(account=account,id=row['applicationKeyId'],secret=row['applicationKey'])
    require(cfg['id'] and cfg['secret'] and cfg['id']!=account,'invalid Reader')
    sealed=ops.seal(pub,cfg)
    ops.save(out/'reader.json.age',sealed)
    require(row['accountId']==account and row['keyName']==NAME and row['namePrefix']==PREFIX and
            sorted(row['bucketIds'])==sorted(b2.TARGETS) and sorted(row['capabilities'])==CAPS
            and row['expirationTimestamp'] is None,'unexpected Reader scope')
    return cfg,hashlib.sha256(sealed).hexdigest()


def main():
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE,(0,0))
    require(sys.stdin.isatty() and sys.argv[1:]==['--create'],'use --create in Terminal')
    require(not OUT.exists(),'existing run, do not recreate')
    raw=(ops.BASE/'cp5.3/myway-backup-key-001/recipient.txt').read_bytes()
    require(hashlib.sha256(raw).hexdigest()==ops.PUB_HASH and backup.digest(ops.ARCHIVE)==ops.PIN,'pin mismatch')
    pub=raw.decode().strip()
    ops.seal(pub,{'test':True})
    cfg,digest=create(pub,OUT)
    api,token=session(cfg)
    print('Reader scope PASS')
    discover(api,token,FIRST)
    download(api,token,FIRST,OUT/'first.dump.age')
    print('Reader exact version, Governance, bytes and SHA-256 PASS')
    receipt=dict(FIRST,reader_sha256=digest,verified_utc=datetime.now(timezone.utc).isoformat())
    ops.save(OUT/'receipt.json',json.dumps(receipt,indent=2).encode())
    print('CP5 INDEPENDENT READER PASS')


if __name__=='__main__':
    try:
        main()
    except urllib.error.HTTPError as exc:
        sys.exit(f'STOP HTTP {exc.code}. Preserve output. Do not recreate.')
    except Exception as exc:
        reason=str(exc) if type(exc) is ValueError else type(exc).__name__
        sys.exit('STOP '+reason+'. Preserve output. Do not recreate.')
