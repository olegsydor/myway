import unittest
from scripts.cp5_b2_retention import TARGETS, EMPTY, configure


class Defaults(unittest.TestCase):
    def setUp(self):
        self.rows = {
            bid: dict(bucketId=bid, bucketName=name, accountId='test', bucketType='allPrivate',
                      revision=1, defaultServerSideEncryption=dict(isClientAuthorizedToRead=True,
                      value=dict(mode='SSE-B2', algorithm='AES256')),
                      fileLockConfiguration=dict(isClientAuthorizedToRead=True,
                      value=dict(isFileLockEnabled=True, defaultRetention=EMPTY)))
            for bid, (name, _) in TARGETS.items()}
        self.writes = []

    def call(self, method, data):
        bid = data['bucketId']
        row = self.rows[bid]
        if method == 'b2_list_buckets':
            return dict(buckets=[row])
        self.assertEqual(method, 'b2_update_bucket')
        self.assertEqual(set(data), {'accountId','bucketId','ifRevisionIs','defaultRetention'})
        self.assertEqual(row['revision'], data['ifRevisionIs'])
        self.assertEqual(data['defaultRetention'], dict(mode='governance',period=dict(
            unit='days', duration=TARGETS[bid][1])))
        row['revision'] += 1
        row['fileLockConfiguration']['value']['defaultRetention'] = data['defaultRetention']
        self.writes.append(bid)
        return row

    def test_apply_once(self):
        configure('test', self.call, False)
        self.assertFalse(self.writes)
        configure('test', self.call, True)
        configure('test', self.call, True)
        self.assertEqual(self.writes, list(TARGETS))

    def test_all_checked_before_mutation(self):
        self.rows[list(TARGETS)[-1]]['bucketType'] = 'allPublic'
        with self.assertRaises(ValueError):
            configure('test', self.call, True)
        self.assertFalse(self.writes)

    def test_existing_policy(self):
        self.rows[list(TARGETS)[1]]['fileLockConfiguration']['value']['defaultRetention'] = dict(mode='compliance')
        with self.assertRaises(ValueError):
            configure('test', self.call, True)
        self.assertFalse(self.writes)

    def test_failed_readback(self):
        def ignored(method, data):
            if method == 'b2_list_buckets':
                return self.call(method, data)
        with self.assertRaises(ValueError):
            configure('test', ignored, True)
