"""Independent backup alerts for the CP5 operator contract."""
import json
from cp5_bridge import OUTPUT

def backup_group():
    def m(name,prod=False):
        assert name+'_seconds' in OUTPUT
        selector = 'instance="myway-prod"' if prod else 'instance=~"myway-prod|myway-drill-cp56-20261221"'
        return 'myway_backup_'+name+'_seconds{'+selector+',job="myway-host"}'
    rules=[]
    def add(name,expr,summary,severity='critical'):
        rules.append(dict(alert='MyWayBackup'+name,expr='max without(service) ('+expr+')',
            labels={'service':'myway','severity':severity},annotations={'summary':'{{ $labels.instance }} | '+summary}))
    add('Failed','time() - '+m('failed')+' < 3600','My Way backup failed or exceeded 25 minutes. Check CP5 status and B2.')
    due='scalar(floor(vector((time() - 300) / 14400))) * 14400'
    add('Missing',f'({m("last_attempt_slot")} < {due}) or (time() - {m("missed")} < 3600)',
        'My Way scheduled backup did not start within five minutes. Check timer and release lock.')
    age='(time() - '+m('verified_snapshot')+')'
    add('AgeWarning',f'({age} >= 16200) and ({age} < 21600)','My Way verified B2 snapshot is at least 4.5 hours old.','warning')
    add('Stale',f'({age} >= 21600) or ({age} < 0)','My Way B2 snapshot is missing, invalid or at least six hours old.')
    add('TelemetryMissing',' or '.join([f'(time() - {m("observed",True)} > 300)',f'({m("observed",True)} > time() + 60)']+
        [f'absent_over_time({m(key[:-8],True)}[5m])' for key in sorted(OUTPUT)]),
        'My Way backup telemetry is unavailable. Check the collector before trusting backup status.')
    return {'groups':[dict(name='myway-backup',interval='1m',rules=rules)]}

if __name__=='__main__':
    print(json.dumps(backup_group(),indent=2))
