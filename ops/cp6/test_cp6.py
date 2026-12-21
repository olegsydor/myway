import json
import re
import tempfile
import unittest
from pathlib import Path

from backup_group import backup_group
from privacy import scan
from rules import group


class CP6(unittest.TestCase):
    def test_markers(self):
        markers = ['cp6_marker_'+str(n) for n in range(8)]
        scan(markers, {'logs': b'ok', 'metrics': b'up 1', 'alerts': b'My Way'})
        for m in markers:
            for name in ('logs','metrics','alerts'):
                with self.assertRaises(ValueError):
                    scan(markers, {name:m.encode()})
        with self.assertRaises(ValueError):
            scan(markers, {'logs':b''})

    def test_cp5_config(self):
        from cp5_bridge import OUTPUT
        regexes=re.findall(r'regex = "([^"]+)"',Path('config-cp5.alloy').read_text())
        for key in OUTPUT:
            self.assertTrue(re.fullmatch(regexes[0],'myway_backup_'+key))
            self.assertTrue(re.fullmatch(regexes[2],'myway_backup_'+key+';;;'))
        alerts=backup_group()['groups'][0]['rules']
        self.assertEqual(len(alerts),5)
        self.assertIn('time() - 300',alerts[1]['expr'])

    def test_rules(self):
        rules = {r['alert']:r for r in group()['rules']}
        self.assertEqual(len(rules),7)
        self.assertIn('< 10', rules['MyWayDiskCritical']['expr'])
        self.assertIn('< 20', rules['MyWayDiskWarning']['expr'])
        self.assertEqual(rules['MyWayServerErrors']['for'],'6m')
        self.assertNotIn('@',json.dumps(rules))
    def test_filters(self):
        config = Path('config.alloy').read_text()
        self.assertIn('sys.env("METRICS_TOKEN")',config)
        regexes = re.findall(r'regex = "([^"]+)"',config)
        for value in ['failed','completed_slot','verified_snapshot']:
            key = 'myway_backup_'+value+'_seconds'
            self.assertTrue(re.fullmatch(regexes[0],key))
            self.assertTrue(re.fullmatch(regexes[2],key+';;;'))
        labels = regexes[-1]
        for field in ('cookie','token','url','path','user','query','password','body'):
            self.assertFalse(re.fullmatch(labels,field))
        for field in ('handler','code','method','server','job','instance'):
            self.assertTrue(re.fullmatch(labels,field))
