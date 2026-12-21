import hashlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from scripts import cp5_reader as reader


class Reader(unittest.TestCase):
    def test_scope(self):
        allowed=dict(capabilities=reader.CAPS, namePrefix='postgres/', buckets=[
            dict(id=bid,name=entry[0]) for bid,entry in reader.b2.TARGETS.items()])
        api=dict(apiUrl='https://api003.backblazeb2.com',downloadUrl='https://f003.backblazeb2.com',
                 s3ApiUrl=reader.backup.URL,allowed=allowed)
        data=dict(apiInfo=dict(storageApi=api),accountId='acct',applicationKeyExpirationTimestamp=None)
        cfg=dict(account='acct',id='reader')
        reader.check_scope(cfg,data)
        for change in [dict(namePrefix=None),dict(buckets=allowed['buckets'][:-1])]+[
                dict(capabilities=reader.CAPS+[cap]) for cap in ('writeFiles','deleteFiles','bypassGovernance')]:
            with patch.dict(allowed,change),self.assertRaises(ValueError):
                reader.check_scope(cfg,data)

    def test_download(self):
        api=dict(downloadUrl='https://f003.backblazeb2.com')
        r=dict(reader.FIRST,bytes=3,sha256=hashlib.sha256(b'abc').hexdigest())
        headers={'X-Bz-File-Id':r['version'],'X-Bz-File-Name':r['key'],'Content-Length':'3',
                 'X-Bz-File-Retention-Mode':'governance',
                 'X-Bz-File-Retention-Retain-Until-Timestamp':str(r['until_ms'])}
        for data,change in [(b'abc',{}),(b'xxx',{}),(b'ab',{}),(b'abc',{'X-Bz-File-Id':'wrong'}),
                            (b'abc',{'X-Bz-File-Retention-Mode':'none'})]:
            with tempfile.TemporaryDirectory() as tmp,patch.object(reader.urllib.request,'build_opener') as opener:
                response=io.BytesIO(data)
                response.status=200
                response.headers={**headers,**change}
                opener.return_value.open.return_value=response
                path=Path(tmp)/'file'
                if data==b'abc' and not change:
                    reader.download(api,'reader-token',r,path)
                    self.assertEqual(path.read_bytes(),data)
                    req=opener.return_value.open.call_args.args[0]
                    self.assertEqual(req.get_header('Authorization'),'reader-token')
                else:
                    with self.assertRaises(ValueError):
                        reader.download(api,'reader-token',r,path)
                    self.assertFalse(path.exists())

    def test_duplicate_guard(self):
        with self.assertRaises(ValueError):
            reader.preflight('acct',lambda *_:dict(keys=[dict(keyName=reader.NAME)],nextApplicationKeyId=None))

    def test_discovery(self):
        r=reader.FIRST
        seen=set()
        def fake(url,token,query):
            self.assertEqual(token,'reader-only')
            seen.add(query['bucketId'])
            if query['bucketId']!=r['bucket_id']:
                self.assertEqual(query['prefix'],'postgres/')
                return dict(files=[])
            return dict(files=[dict(fileId=r['version'],fileName=r['key'],action='upload',
                                     contentLength=r['bytes'],bucketId=r['bucket_id'])])
        with patch.object(reader.b2,'request',fake):
            reader.discover(dict(apiUrl='test'),'reader-only',r)
        self.assertEqual(seen,set(reader.b2.TARGETS))
