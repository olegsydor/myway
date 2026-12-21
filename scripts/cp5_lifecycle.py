"""One-time operator setup. Only the three named production buckets, postgres/ prefix."""
import sys
import urllib.error
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cp5_b2_retention import admin, inspect, require, TARGETS


def desired(days):
    return dict(fileNamePrefix='postgres/', daysFromUploadingToHiding=days, daysFromHidingToDeleting=1)


def configure(account, call, apply):
    def read(bid):
        rows = call('b2_list_buckets', dict(accountId=account, bucketId=bid))['buckets']
        require(len(rows) == 1, 'bucket identity')
        row = rows[0]
        rev, pending = inspect(row, account, bid)
        require(pending is None, 'unexpected Governance')
        rules = row['lifecycleRules']
        if rules == []:
            require(rev == 3, 'unexpected empty bucket configuration revision')
            return rev, True
        require(len(rules) == 1, 'existing rules conflict')
        rule = dict(rules[0])
        require(rule.pop('daysFromStartingToCancelingUnfinishedLargeFiles', None) is None,
                'unrelated multipart rule')
        target = desired(TARGETS[bid][1])
        require(rule == target and all(type(rule[k]) is int for k in target if k.startswith('days')),
                'existing policy differs')
        return rev, False

    plan = {bid:read(bid) for bid in TARGETS}
    if not apply:
        print('READ ONLY. Pending rules:', sum(pending for _,pending in plan.values()))
        return
    for bid,(rev,pending) in plan.items():
        if not pending:
            continue
        name,days = TARGETS[bid]
        print('Applying',name,'postgres/',days,'days then 1 day',flush=True)
        call('b2_update_bucket',dict(accountId=account,bucketId=bid,ifRevisionIs=rev,
                                     lifecycleRules=[desired(days)]))
        after,still_pending = read(bid)
        require(after > rev and not still_pending,'readback mismatch')
    print(datetime.now(timezone.utc).isoformat(),'B2 LIFECYCLE CONFIG 3/3 PASS')


def main():
    require(sys.argv[1:] in ([],['--apply']), 'expected --apply or no arguments')
    apply=bool(sys.argv[1:])
    caps={'listBuckets','readBucketRetentions','readBucketEncryption'}
    if apply:
        caps.add('writeBuckets')
    configure(*admin(caps),apply)


if __name__=='__main__':
    try:
        main()
    except urllib.error.HTTPError as e:
        sys.exit(f'STOP HTTP {e.code}. Check state without --apply.')
    except Exception as e:
        reason=str(e) if type(e) is ValueError else type(e).__name__
        sys.exit('STOP '+reason+'. Check state without --apply.')
