"""Render a Prometheus rule group for Grafana Cloud Metrics."""
import json
import sys

INSTANCE = '{instance="myway-prod"}'


def group():
    rules = []

    def add(name, expr, delay='0m', severity='critical'):
        rules.append(dict(alert='MyWay'+name, expr=expr.replace('@', INSTANCE),
                          labels=dict(severity=severity, service='myway'),
                          annotations=dict(summary='My Way / '+name), **{'for': delay}))

    disk = '100 * node_filesystem_avail_bytes@ / node_filesystem_size_bytes@'
    add('DiskWarning', f'({disk} < 20) and ({disk} >= 10)', '1m', 'warning')
    add('DiskCritical', disk+' < 10')
    add('ServerErrors', 'sum(increase(caddy_http_request_duration_seconds_count{instance="myway-prod",job="myway-edge",handler="subroute",code=~"5[0-9][0-9]"}[5m])) >= 5', '6m')
    for name, metric in [('Disk','node_filesystem_avail_bytes'),('DiskSize','node_filesystem_size_bytes')]:
        add(name+'SignalMissing', f'absent_over_time({metric}@[5m])')
    add('EdgeSignalMissing', 'absent_over_time(caddy_http_request_duration_seconds_count{instance="myway-prod",job="myway-edge",handler="subroute"}[5m])')
    add('CollectorError','(up@ == 0) or (node_textfile_scrape_error@ > 0)', '2m')
    return dict(name='myway-production', interval='1m', rules=rules)


def infra():
    g=group()
    for rule in g['rules']:
        rule['expr']='max without(service) ('+rule['expr']+')'
    return {'groups':[g]}

if __name__ == '__main__':
    print(json.dumps(infra(),indent=2))
