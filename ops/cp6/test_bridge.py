import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import cp5_bridge as b

S=1440000
def sample(slot=S,start=S,failed=0,running=0):
    vals=dict(last_attempt_slot_seconds=slot,last_attempt_start_seconds=start,
              last_verified_snapshot_seconds=slot-14400 if failed or running else start,
              last_verified_upload_seconds=slot-14390 if failed or running else start+2,
              failed=failed,running=running,success=1-failed-running)
    return ''.join(f'myway_backup_{k} {v}\n' for k,v in vals.items())

class Bridge(unittest.TestCase):
    def test_missing(self):
        f=b.parse(sample(S-14400,S-14400),S)
        self.assertEqual(b.project(f,S+299)['missed_seconds'],0)
        self.assertEqual(b.project(f,S+300)['missed_seconds'],S+300)

    def test_timeout(self):
        f=b.parse(sample(running=1),S)
        self.assertEqual(b.project(f,S+1499)['failed_seconds'],0)
        self.assertEqual(b.project(f,S+1500)['failed_seconds'],S+1500)

    def test_failure(self):
        f=b.parse(sample(failed=1),S)
        self.assertEqual(b.project(f,S)['failed_seconds'],S)
        self.assertEqual(b.project(f,S)['verified_snapshot_seconds'],S-14400)

    def test_reject(self):
        for bad in ('',sample()+'secret 1\n',sample()+sample(),sample(S,S+1)):
            with self.assertRaises(ValueError): b.parse(bad,S+2)

    @patch('cp5_bridge.subprocess.run')
    def test_journal(self,run):
        run.return_value.stdout=json.dumps({'__REALTIME_TIMESTAMP':str((S+15)*1000000),
                'MESSAGE':json.dumps({'result':'failed','test':'secret'})}).encode()
        f=b.parse(sample(),S+60)
        with tempfile.TemporaryDirectory() as temp:
            dest=Path(temp)/'backup.prom'
            b.write(b.project(f,S+60,*b.history(S+60)),dest)
            self.assertIn('failed_seconds 1440015',dest.read_text())
            self.assertNotIn('secret',dest.read_text())
            self.assertEqual(len(dest.read_text().splitlines()),5)

class JointTest(unittest.TestCase):
    def test_drill(self):
        from cp56_drill import fixture
        for now in [S,S+299,S+300,S+14399]:
            for fault in [False,True]:
                out=fixture(vars(b),now,fault)
                self.assertEqual(out['failed_seconds'],now if fault else 0)
                self.assertEqual(out['missed_seconds'],now if fault else 0)
                self.assertEqual(now-out['verified_snapshot_seconds']>=21600,fault)

    def test_isolation(self):
        from backup_group import backup_group
        rules=backup_group()['groups'][0]['rules']
        self.assertEqual(len(rules),5)
        for rule in rules:
            self.assertEqual('myway-drill-cp56-20261221' in rule['expr'],rule['alert']!='MyWayBackupTelemetryMissing')
        self.assertEqual(rules[-1]['expr'].count('absent_over_time'),5)
        config=Path('config-cp5.alloy').read_text()
        self.assertEqual(config.count('myway_(drill_)?backup_'),2)
        self.assertLess(config.index('myway-drill-cp56-20261221'),config.index('myway_backup_$1'))
