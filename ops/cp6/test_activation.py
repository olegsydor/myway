import re
import subprocess
import unittest
from pathlib import Path
from hashlib import sha256


class ActivationTests(unittest.TestCase):
    def test_hashes(self):
        s=Path('activate-host.sh').read_text()
        for name in ('config.alloy','myway-alloy.service','check-mount.sh'):
            self.assertIn(sha256(Path(name).read_bytes()).hexdigest(),s)

    def test_counter_gate(self):
        s=Path('activate-host.sh').read_text()
        program=re.search(r"/metrics 2>/dev/null [|] awk '(.*?)'; then",s,re.S)[1]
        for sent,failed,expected in [(0,0,1),(80,0,0),(10,1,1)]:
            data=('prometheus_remote_storage_samples_total{remote_name="a"} %s\n'
                  'prometheus_remote_storage_samples_failed_total{remote_name="a"} %s\n')%(sent,failed)
            result=subprocess.run(['awk',program],input=data,capture_output=True,text=True)
            self.assertEqual(result.returncode,expected)

    def test_wrapper(self):
        subprocess.run(['bash','-n','activate-host.sh'],check=True)
        subprocess.run(['bash','-c','ssh(){ bash -n -c "${!#}"; }; export -f ssh; bash activate-alloy.sh'],check=True)
