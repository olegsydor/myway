"""Operator-only B2 configuration. Default read-only. No secrets in argv or files."""
import base64
import getpass
import json
import re
import sys
import urllib.request
import urllib.error
import warnings
from datetime import datetime, timezone

TARGETS = {
    'a5404e09ca149d8ba6280116': ('myway-prod-intraday-01', 7),
    '6580ae49ca149d8ba6280116': ('myway-prod-daily-01', 30),
    '3560de29ca149d8ba6280116': ('myway-prod-weekly-01', 90),
}
EMPTY = {'mode': None, 'period': None}


def require(value, reason):
    if not value:
        raise ValueError(reason)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError('redirect refused')


def request(url, auth, data=None):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    body = None if data is None else json.dumps(data).encode()
    req = urllib.request.Request(url, data=body, headers={
        'Authorization': auth, 'Content-Type': 'application/json'})
    with opener.open(req, timeout=30) as resp:
        require(resp.status == 200, 'unexpected status')
        return json.load(resp)


def inspect(row, account, bid):
    name, days = TARGETS[bid]
    require(row['accountId'] == account and row['bucketId'] == bid and
            row['bucketName'] == name, 'bucket identity mismatch')
    require(row['bucketType'] == 'allPrivate', 'unexpected visibility')
    enc = row['defaultServerSideEncryption']
    require(enc['isClientAuthorizedToRead'] is True and
            enc['value']['mode'] == 'SSE-B2' and enc['value']['algorithm'] == 'AES256',
            'SSE-B2 not verified')
    lock = row['fileLockConfiguration']
    require(lock['isClientAuthorizedToRead'] is True and
            lock['value']['isFileLockEnabled'] is True, 'Object Lock not verified')
    target = dict(mode='governance', period=dict(duration=days, unit='days'))
    current = lock['value']['defaultRetention']
    require(current in (EMPTY, target), 'unexpected existing retention, unchanged')
    rev = row['revision']
    require(type(rev) is int and rev >= 0, 'bad revision')
    print(name, 'revision', rev, 'Governance ' + str(days) + 'd' if current == target else 'unset', flush=True)
    return rev, None if current == target else target


def configure(account, call, apply):
    def read(bid):
        rows = call('b2_list_buckets', dict(accountId=account, bucketId=bid))['buckets']
        require(len(rows) == 1, 'missing or ambiguous bucket')
        return inspect(rows[0], account, bid)

    plan = {bid: read(bid) for bid in TARGETS}
    if not apply:
        print('READ ONLY', 'all defaults verified' if all(not t for _, t in plan.values()) else 'pending defaults')
        return
    for bid, (rev, target) in plan.items():
        if target is None:
            continue
        print('Setting default only:', TARGETS[bid][0], flush=True)
        call('b2_update_bucket', dict(accountId=account, bucketId=bid,
                                     ifRevisionIs=rev, defaultRetention=target))
        current, pending = read(bid)
        require(current > rev and pending is None, 'readback mismatch')
    print(datetime.now(timezone.utc).isoformat(), 'B2 GOVERNANCE 3/3 PASS')


def admin(caps):
    require(sys.stdin.isatty(), 'interactive terminal required')
    warnings.simplefilter('error', getpass.GetPassWarning)
    key = getpass.getpass('B2 Key ID (hidden): ')
    secret = getpass.getpass('B2 Application Key (hidden): ')
    require(key and secret, 'missing credentials')
    auth = 'Basic ' + base64.b64encode((key + ':' + secret).encode()).decode()
    result = request('https://api.backblazeb2.com/b2api/v4/b2_authorize_account', auth)
    api = result['apiInfo']['storageApi']
    require(api['s3ApiUrl'] == 'https://s3.eu-central-003.backblazeb2.com'
            and re.fullmatch(r'https://api[0-9]+\.backblazeb2\.com', api['apiUrl']), 'endpoint mismatch')
    missing = caps.difference(api['allowed']['capabilities'])
    require(not missing, 'missing capabilities: ' + ', '.join(sorted(missing)))

    def call(method, data):
        return request(api['apiUrl'] + '/b2api/v4/' + method, result['authorizationToken'], data)
    return result['accountId'], call


def main():
    require(sys.argv[1:] in ([], ['--apply']), 'usage: cp5_b2_retention.py [--apply]')
    apply = bool(sys.argv[1:])
    caps = {'listBuckets', 'readBucketRetentions', 'readBucketEncryption'}
    if apply:
        caps.update({'writeBuckets', 'writeBucketRetentions'})
    configure(*admin(caps), apply)


if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as e:
        sys.exit(f'STOP HTTP {e.code}. Run without --apply to check state.')
    except Exception as e:
        reason = str(e) if type(e) is ValueError else type(e).__name__
        sys.exit('STOP ' + reason + '. Check state before further changes.')
