import unittest
from scripts import cp5_lifecycle as lc


class Lifecycle(unittest.TestCase):
    def setUp(self):
        self.rows={}
        self.writes=[]
        for bid,(name,days) in lc.TARGETS.items():
            self.rows[bid]=dict(accountId='owner',bucketId=bid,bucketName=name,
                bucketType='allPrivate',revision=3,lifecycleRules=[],
                defaultServerSideEncryption=dict(isClientAuthorizedToRead=True,
                    value=dict(mode='SSE-B2',algorithm='AES256')),
                fileLockConfiguration=dict(isClientAuthorizedToRead=True,value=dict(
                    isFileLockEnabled=True,defaultRetention=dict(mode='governance',
                        period=dict(duration=days,unit='days')))))

    def call(self,method,data):
        bid=data['bucketId']
        row=self.rows[bid]
        if method=='b2_list_buckets':
            return dict(buckets=[row])
        self.assertEqual(method,'b2_update_bucket')
        self.assertEqual(set(data),{'accountId','bucketId','ifRevisionIs','lifecycleRules'})
        self.assertEqual(data['ifRevisionIs'],row['revision'])
        self.assertEqual(data['lifecycleRules'],[dict(fileNamePrefix='postgres/',
            daysFromUploadingToHiding=lc.TARGETS[bid][1],daysFromHidingToDeleting=1)])
        self.writes.append(bid)
        row['revision']+=1
        row['lifecycleRules']=[dict(data['lifecycleRules'][0],daysFromStartingToCancelingUnfinishedLargeFiles=None)]

    def test_apply_once(self):
        lc.configure('owner',self.call,False)
        self.assertFalse(self.writes)
        for _ in range(2):
            lc.configure('owner',self.call,True)
        self.assertEqual(self.writes,list(lc.TARGETS))

    def test_preflight_guards(self):
        row=list(self.rows.values())[-1]
        for update in [dict(revision=4),dict(lifecycleRules=[{'fileNamePrefix':''}]),
                       dict(bucketType='allPublic'),dict(bucketName='myway-dr-sandbox-01')]:
            with self.subTest(update=update):
                old=row.copy()
                row.update(update)
                with self.assertRaises(ValueError):
                    lc.configure('owner',self.call,True)
                self.assertFalse(self.writes)
                row.update(old)

    def test_no_readback(self):
        def skip(op,params):
            if op=='b2_list_buckets':
                return self.call(op,params)
        with self.assertRaises(ValueError):
            lc.configure('owner',skip,True)
