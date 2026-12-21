import unittest
from smoke_network import choose

class SmokeNetwork(unittest.TestCase):
    def test_original_free(self):
        self.assertEqual(choose(['172.31.0.0/16','fd00::/64']), '172.30.24')

    def test_conflicts(self):
        for network in ('172.30.24.0/24','172.30.24.128/25','172.30.0.0/16'):
            self.assertNotEqual(choose([network]), '172.30.24')

    def test_no_space(self):
        with self.assertRaises(SystemExit):
            choose(['172.16.0.0/12','10.0.0.0/8'])
