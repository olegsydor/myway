import contextlib
import io
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

from edge_delta import verify
from rules import group

METRIC = 'caddy_http_request_duration_seconds_count'
LINE = METRIC + '{code="500",handler="subroute",method="GET",server="srv0"} 1\n'
OK = LINE.replace('500','200')


class EdgeTests(unittest.TestCase):
    def test_observed_delta(self):
        with contextlib.redirect_stdout(io.StringIO()):
            verify(OK, OK.replace('} 1','} 2') + LINE)
            for after in (OK, OK+LINE.replace('} 1','} 2'), LINE.replace('subroute','reverse_proxy')):
                with self.assertRaises(SystemExit):
                    verify(OK, after)

    def test_filter_and_alerts(self):
        edge = Path('config.alloy').read_text().split('prometheus.relabel "edge" {')[1]
        regex = re.search('regex = "([^"]+)"', edge)[1]
        for code in (200,500,502,503,599):
            self.assertTrue(re.fullmatch(regex, f'{METRIC};subroute;{code}'))
        for handler in ['reverse_proxy','file_server','']:
            self.assertFalse(re.fullmatch(regex, f'{METRIC};{handler};500'))
        expr = {r['alert']:r['expr'] for r in group()['rules']}
        for name in ['MyWayServerErrors','MyWayEdgeSignalMissing']:
            self.assertIn('job="myway-edge",handler="subroute"', expr[name])
        self.assertIn('code=~"5[0-9][0-9]"',expr['MyWayServerErrors'])

    def test_privacy_and_counter(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp)
            (d/'markers').write_text(''.join(f'cp6_synthetic_{n}\n' for n in range(8)))
            for logs, metrics, success in [('api- db- caddy-',OK+LINE,True),
                                           ('api- db- caddy-',OK,False),
                                           ('api- db- caddy- cp6_synthetic_2',LINE,False)]:
                (d/'logs').write_text(logs)
                (d/'metrics').write_text(metrics)
                proc = subprocess.run([sys.executable,'privacy.py',tmp], capture_output=True)
                self.assertEqual(proc.returncode==0,success)
