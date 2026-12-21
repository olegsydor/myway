import json
import tempfile
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
from scripts import cp5_producers as p


class ProducerTests(TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)/'test'
        self.calls = []

    def create(self,method,spec):
        self.assertEqual(method,'b2_create_key')
        self.assertEqual(set(spec['capabilities']),{'readFiles','writeFiles','readFileRetentions'})
        self.assertEqual(spec['namePrefix'],'postgres/')
        self.assertEqual(len(spec['bucketIds']),1)
        self.assertNotIn('95d01ea9cae46d0ba6280116',spec['bucketIds'])
        self.calls.append(spec)
        return dict(spec,applicationKeyId='test'+str(len(self.calls)),applicationKey='TEST-SECRET',
                    expirationTimestamp=None)

    def test_scoped(self):
        with patch.object(p,'seal',return_value=b'fixture') as seal,patch.object(p.backup,'authorize') as auth:
            p.provision('account',self.create,'pub',self.out)
            self.assertEqual(auth.call_count,3)
            self.assertEqual(set(seal.call_args.args[1]['tiers']),{'7','30','90'})
        self.assertEqual(sorted(f.name for f in self.out.iterdir()),['backup.json.age','receipt.json'])
        self.assertNotIn('TEST-SECRET',(self.out/'receipt.json').read_text())

    def test_conflict(self):
        first = next(iter(p.specs().values()))
        with self.assertRaises(ValueError):
            p.preflight('account',lambda *_:dict(keys=[first],nextApplicationKeyId=None))

    def test_fail_closed(self):
        with patch.object(p,'seal',return_value=b'fixture'),patch.object(p.backup,'authorize',side_effect=ValueError):
            with self.assertRaises(ValueError):
                p.provision('account',self.create,'pub',self.out)
            self.assertEqual(len(self.calls),1)
            self.assertFalse((self.out/'backup.json.age').exists())
            with self.assertRaises(FileExistsError):
                p.provision('account',self.create,'pub',self.out)
