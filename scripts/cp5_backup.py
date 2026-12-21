"""Run via myway-backup.service. No plaintext archive on the host filesystem."""
import base64
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess as sp
import sys
import time
import urllib.request
import urllib.error
import urllib.parse
import uuid
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
STATE = Path('/var/lib/myway-backup')
TMP = STATE
AGE = str(ROOT / 'bin/age')
AGE_SHA = '6626cb0c408c915ed7a0142e07a372407b7026acc851ae9850bdfed17f5707af'
REGION = 'eu-central-003'
URL = f'https://s3.{REGION}.backblazeb2.com'
PREFIX = 'postgres/'
CAPS = {'writeFiles', 'readFiles', 'readFileRetentions'}
SLOT = 14400
LIMIT = 256 * 1024**2


def check(ok):
    if not ok:
        raise ValueError('verification failed')


def tier(slot):
    t = datetime.fromtimestamp(slot, timezone.utc)
    return 7 if t.hour else (90 if t.weekday() == 6 else 30)


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024**2), b''):
            h.update(block)
    return h.hexdigest()


def publish(path, content):
    tmp = path.with_suffix('.new')
    with tmp.open('w') as f:
        f.write(content)
        f.flush()
        os.fsync(f.fileno())
    tmp.replace(path)


def report(state):
    publish(STATE / 'status.json', json.dumps(state) + '\n')
    values = dict(last_attempt_slot_seconds=state['slot'],
                  last_attempt_start_seconds=state['start'],
                  last_verified_snapshot_seconds=state.get('verified', {}).get('snapshot', 0),
                  last_verified_upload_seconds=state.get('verified', {}).get('finished', 0),
                  failed=int(state['result'] == 'failed'),
                  running=int(state['result'] == 'running'),
                  success=int(state['result'] == 'success'))
    publish(STATE / 'backup.prom', ''.join(f'myway_backup_{k} {v}\n' for k, v in values.items()))
    print(json.dumps(state), flush=True)


def scope(data, cfg):
    api = data['apiInfo']['storageApi']
    allowed = api['allowed']
    check(data['accountId'] == cfg['account'] != cfg['id'])
    check(api['s3ApiUrl'] == URL and allowed['namePrefix'] == PREFIX)
    check(allowed['buckets'] == [{'id': cfg['bucket_id'], 'name': cfg['bucket']}])
    check(set(allowed['capabilities']) == CAPS)
    expiry = data['applicationKeyExpirationTimestamp']
    check(expiry is None or expiry / 1000 > time.time() + 1800)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError('redirect')


def authorize(cfg):
    token = base64.b64encode((cfg['id'] + ':' + cfg['secret']).encode()).decode()
    req = urllib.request.Request('https://api.backblazeb2.com/b2api/v4/b2_authorize_account',
                                 headers={'Authorization': 'Basic ' + token})
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    with client.open(req, timeout=20) as response:
        return endpoint(json.load(response), cfg)


def encrypt(command, recipient, path):
    check(re.fullmatch('age1[023456789acdefghjklmnpqrstuvwxyz]{58}', recipient))
    with path.open('xb') as out, sp.Popen(command, stdout=sp.PIPE, stderr=sp.DEVNULL) as dump:
        try:
            with sp.Popen([AGE, '-r', recipient], stdin=dump.stdout, stdout=sp.PIPE,
                          stderr=sp.DEVNULL) as enc:
                dump.stdout.close()
                try:
                    for block in iter(lambda: enc.stdout.read(1024**2), b''):
                        check(out.tell() + len(block) <= LIMIT)
                        out.write(block)
                    check(enc.wait() == 0 and out.tell() > 256)
                finally:
                    if enc.poll() is None:
                        enc.kill()
            check(dump.wait(timeout=30) == 0)
        finally:
            if dump.poll() is None:
                dump.kill()


def endpoint(data, cfg):
    scope(data, cfg)
    api = data['apiInfo']['storageApi']
    check(re.fullmatch(r'https://api[0-9]+\.backblazeb2\.com', api['apiUrl']))
    check(re.fullmatch(r'https://f[0-9]+\.backblazeb2\.com', api['downloadUrl']))
    return api['apiUrl'], api['downloadUrl'], data['authorizationToken']


def upload_destination(route, bid):
    url = urllib.parse.urlsplit(route['uploadUrl'])
    check(route['bucketId'] == bid and url.scheme == 'https' and not url.fragment)
    check(re.fullmatch(r'pod-[0-9-]+\.backblaze\.com', url.netloc))
    path = '/b2api/v4/b2_upload_file'
    check((url.path == path and urllib.parse.parse_qs(url.query).get('bucket') == [bid])
          or (not url.query and re.fullmatch(path + '/' + re.escape(bid) + '/[A-Za-z0-9_-]+', url.path)))


def get_json(client, request):
    with client.open(request, timeout=90) as response:
        check(response.status == 200)
        return json.loads(response.read(65536))


def transfer(cfg, days, snapshot, path, session, state):
    api, download, token = session
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    bid = cfg['bucket_id']
    key = f'{PREFIX}{snapshot}-{uuid.uuid4().hex}.dump.age'
    size = path.stat().st_size
    check(256 < size <= LIMIT)
    sha1, sha256 = hashlib.sha1(usedforsecurity=False), hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024**2), b''):
            sha1.update(block)
            sha256.update(block)
        stream.seek(0)
        state['phase'] = 'upload_url'
        route = get_json(client, urllib.request.Request(
            api + '/b2api/v4/b2_get_upload_url?' + urllib.parse.urlencode({'bucketId': bid}),
            headers={'Authorization': token}))
        upload_destination(route, bid)
        state['phase'] = 'upload'
        state['attempt_key'] = key
        started = int(time.time())
        result = get_json(client, urllib.request.Request(route['uploadUrl'], data=stream, method='POST',
            headers={'Authorization': route['authorizationToken'], 'Content-Length': str(size),
                     'Content-Type': 'application/octet-stream', 'X-Bz-Content-Sha1': sha1.hexdigest(),
                     'X-Bz-File-Name': urllib.parse.quote(key, safe='')}))
    state['phase'] = 'receipt'
    version = result['fileId']
    check(result['bucketId'] == bid and result['fileName'] == key and result['contentLength'] == size)
    check(result['contentSha1'] == sha1.hexdigest() and result['action'] == 'upload')
    check(re.fullmatch('4_z' + re.escape(bid) + '_[A-Za-z0-9_-]+', version))
    state['attempt_version'] = version
    state['phase'] = 'readback'
    req = urllib.request.Request(download + '/b2api/v4/b2_download_file_by_id?' +
                                 urllib.parse.urlencode({'fileId': version}), headers={'Authorization': token})
    with client.open(req, timeout=90) as response:
        h = response.headers
        check(response.status == 200 and h['X-Bz-File-Id'] == version)
        check(urllib.parse.unquote(h['X-Bz-File-Name']) == key and int(h['Content-Length']) == size)
        state['phase'] = 'retention'
        check(h['X-Bz-File-Retention-Mode'] == 'governance')
        until = int(h['X-Bz-File-Retention-Retain-Until-Timestamp']) / 1000
        check(started - 60 <= until - days * 86400 <= time.time() + 60)
        state['phase'] = 'checksum'
        actual = hashlib.sha256()
        received = 0
        for block in iter(lambda: response.read(1024**2), b''):
            received += len(block)
            check(received <= size)
            actual.update(block)
        check(received == size and actual.digest() == sha256.digest())
    return dict(bucket=cfg['bucket'], key=key, version=version, sha256=sha256.hexdigest(), bytes=size,
                until=datetime.fromtimestamp(until, timezone.utc).isoformat(),
                snapshot=snapshot, finished=int(time.time()))


TARGETS = {
    '7': ('myway-prod-intraday-01', 'a5404e09ca149d8ba6280116'),
    '30': ('myway-prod-daily-01', '6580ae49ca149d8ba6280116'),
    '90': ('myway-prod-weekly-01', '3560de29ca149d8ba6280116'),
}


def validate_config(config):
    check(set(config) == {'recipient', 'tiers'} and set(config['tiers']) == set(TARGETS))
    check(hashlib.sha256((config['recipient']+'\n').encode()).hexdigest() ==
          'd201cc2c2926cf4062ba61ef40b7f899220d8485d04a928bd8e0feefabfd416a')
    for tier_id, pair in TARGETS.items():
        item = config['tiers'][tier_id]
        check(set(item) == {'account','bucket','bucket_id','id','secret'})
        check((item['bucket'], item['bucket_id']) == pair)
        check(item['secret'] and item['id'] and item['account'] and item['id'] != item['account'])
    check(len({item['id'] for item in config['tiers'].values()}) == 3)
    check(len({item['account'] for item in config['tiers'].values()}) == 1)


def check_space(directory):
    fs = os.statvfs(directory)
    check(fs.f_bavail * fs.f_frsize >= LIMIT + 5 * 1024**3)


def perform(state):
    days = tier(state['slot'])
    config = json.loads((Path(os.environ['CREDENTIALS_DIRECTORY']) / 'backup.json').read_text())
    validate_config(config)
    cfg = config['tiers'][str(days)]
    check(digest(Path(AGE)) == AGE_SHA)
    release = Path('/opt/myway/current').resolve(strict=True).name
    check(re.fullmatch(r'[0-9a-f]{7,40}', release))
    state['phase'] = 'authorize'
    session = authorize(cfg)
    state['phase'] = 'space'
    path = TMP / 'archive.age'
    path.unlink(missing_ok=True)
    check_space(TMP)
    state['phase'] = 'dump_encrypt'
    command = ['docker', 'exec', 'myway-prod-db-1', 'sh', '-c',
               (ROOT / 'deploy/db-client.sh').read_text(), 'myway-db',
               'pg_dump', '--format=custom', '--lock-wait-timeout=15s']
    snapshot = int(time.time())
    check(snapshot // SLOT * SLOT == state['slot'])
    try:
        encrypt(command, config['recipient'], path)
        state['phase'] = 'upload_verify'
        record = transfer(cfg, days, snapshot, path, session, state)
        record['recipient'] = config['recipient']
        record['release'] = release
        return record
    finally:
        path.unlink(missing_ok=True)


def main():
    os.umask(0o077)
    now = int(time.time())
    state = dict(slot=now // SLOT * SLOT, start=now, result='running', phase='preflight')
    try:
        previous = STATE / 'status.json'
        if previous.exists():
            old = json.loads(previous.read_text())
            if 'verified' in old:
                state['verified'] = old['verified']
        report(state)
        with open('/run/lock/myway-release.lock', 'a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            record = perform(state)
    except Exception as exc:
        state['error'] = type(exc).__name__
        if isinstance(exc, urllib.error.HTTPError):
            state['http'] = exc.code
        state['result'] = 'failed'
        report(state)
        return 1
    state.update(result='success', phase='complete', verified=record)
    report(state)
    return 0


if __name__ == '__main__':
    sys.exit(main())
