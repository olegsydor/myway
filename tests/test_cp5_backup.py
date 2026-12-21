import contextlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from scripts import cp5_backup as b


class Backup(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.path = self.root / 'test.age'

    def test_tiers(self):
        self.assertEqual([b.tier(t * 14400) for t in range(19)].count(7), 15)
        self.assertEqual(b.tier(0), 30)
        self.assertEqual(b.tier(3 * 86400), 90)

    def test_scope(self):
        cfg = dict(account='owner', id='producer', bucket='prod', bucket_id='123')
        allowed = dict(namePrefix='postgres/', buckets=[dict(id='123', name='prod')],
                       capabilities=list(b.CAPS))
        data = dict(accountId='owner', applicationKeyExpirationTimestamp=None,
                    apiInfo=dict(storageApi=dict(s3ApiUrl=b.URL, allowed=allowed)))
        b.scope(data, cfg)
        for change in [dict(namePrefix=None), dict(buckets=[])] + [
                dict(capabilities=list(b.CAPS) + [extra]) for extra in
                ['deleteFiles', 'writeBuckets', 'bypassGovernance', 'writeFileRetentions']]:
            with self.subTest(change=change), patch.dict(allowed, change), self.assertRaises(ValueError):
                b.scope(data, cfg)

    @unittest.skipUnless(shutil.which('age') and shutil.which('age-keygen'), 'needs age')
    def test_stream(self):
        keygen = shutil.which('age-keygen')
        key = subprocess.run([keygen, '-pq=false'], capture_output=True, check=True).stdout
        recipient = subprocess.check_output([keygen, '-y'], input=key).decode().strip()
        with patch.object(b, 'AGE', shutil.which('age')):
            cmd = [sys.executable, '-c', 'print("test"*50000)']
            b.encrypt(cmd, recipient, self.path)
            self.assertNotIn(b'testtest', self.path.read_bytes())
            out = subprocess.check_output([b.AGE, '-d', '-i', '-', str(self.path)], input=key)
            self.assertEqual(out, b'test' * 50000 + b'\n')
            self.path.unlink()
            with self.assertRaises(ValueError):
                b.encrypt([*cmd[:2], cmd[2] + ';exit(1)'], recipient, self.path)
            self.path.unlink()
            with patch.object(b, 'LIMIT', 1024), self.assertRaises(ValueError):
                b.encrypt(cmd, recipient, self.path)

    def test_remote(self):
        cfg = dict(bucket='prod',bucket_id='abcd')
        data = b'ciphertext'*100
        auth = ('https://api003.backblazeb2.com','https://f003.backblazeb2.com','dummy')
        for case in ['ok','wrong_version','corrupt','short_lock','missing_version','bad_host','truncated','mode']:
            with self.subTest(case=case):
                self.path.write_bytes(data)
                state = {}
                version = '4_zabcd_v1'
                class Response(io.BytesIO):
                    status = 200

                def fake(req, timeout):
                    if 'get_upload_url' in req.full_url:
                        host = 'attacker.invalid' if case=='bad_host' else 'pod-003-1234-01.backblaze.com'
                        obj = dict(bucketId='abcd',authorizationToken='upload',uploadUrl=
                                   f'https://{host}/b2api/v4/b2_upload_file/abcd/test')
                    elif 'b2_upload_file' in req.full_url:
                        self.assertEqual(req.data.read(),data)
                        self.assertEqual(req.get_header('Authorization'),'upload')
                        obj = dict(action='upload',bucketId='abcd',fileName=state['attempt_key'],
                                   fileId='null' if case=='missing_version' else version,
                                   contentLength=len(data),contentSha1=b.hashlib.sha1(data).hexdigest())
                    else:
                        self.assertTrue(req.full_url.endswith('fileId='+version))
                        self.assertEqual(req.get_header('Authorization'),'dummy')
                        r = Response(data[:-1] if case=='truncated' else
                                     (b'x'+data[1:] if case=='corrupt' else data))
                        days = 6 if case=='short_lock' else 7
                        r.headers={'X-Bz-File-Id':'wrong' if case=='wrong_version' else version,
                                   'Content-Length':str(len(data)),
                                   'X-Bz-File-Name':state['attempt_key'],
                                   'X-Bz-File-Retention-Mode':'compliance' if case=='mode' else 'governance',
                                   'X-Bz-File-Retention-Retain-Until-Timestamp':str(int((b.time.time()+days*86400)*1000))}
                        return r
                    return Response(json.dumps(obj).encode())

                with patch.object(b.urllib.request,'build_opener') as opener:
                    opener.return_value.open.side_effect=fake
                    if case=='ok':
                        self.assertEqual(b.transfer(cfg,7,1,self.path,auth,state)['version'],version)
                    else:
                        with self.assertRaises(ValueError):
                            b.transfer(cfg,7,1,self.path,auth,state)

    def test_space(self):
        with patch.object(b.os,'statvfs') as stat:
            fs=stat.return_value
            fs.f_frsize=1024**2
            for mib in (381,5375):
                fs.f_bavail=mib
                with self.assertRaises(ValueError):
                    b.check_space(self.root)
            fs.f_bavail=65000
            b.check_space(self.root)

    def test_last_success(self):
        state = self.root / 'status.json'
        original = dict(snapshot=1000, finished=1100)
        state.write_text(json.dumps(dict(verified=original)))
        with patch.object(b, 'STATE', self.root), patch.object(b, 'open', create=True) as mocked, \
             patch.object(b.fcntl, 'flock'), patch.object(b, 'perform', side_effect=ValueError('SECRET')), \
             contextlib.redirect_stdout(io.StringIO()) as output, patch.object(b.os, 'umask'):
            self.assertEqual(b.main(), 1)
            mocked.assert_called_once()
            self.assertNotIn('SECRET', output.getvalue())
        self.assertEqual(json.loads(state.read_text())['verified'], original)
        self.assertIn('myway_backup_failed 1', (self.root/'backup.prom').read_text())
