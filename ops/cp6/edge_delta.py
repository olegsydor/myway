"""Print only bounded status/handler aggregates, never raw telemetry."""
import re
import sys
from pathlib import Path
from collections import Counter


def counters(raw):
    totals = Counter()
    for line in raw.splitlines():
        match = re.fullmatch(r'caddy_http_request_duration_seconds_count\{(.*)\}\s+([0-9.eE+-]+)(?:\s+.*)?',line)
        if not match:
            continue
        labels = dict(re.findall(r'(\w+)="([^"]*)"', match[1]))
        code = labels.get('code','absent')
        handler = labels.get('handler','absent')
        if not re.fullmatch(r'[a-z_]{1,48}',handler):
            handler = 'other'
        if not re.fullmatch(r'[1-5][0-9xX]{2}|absent',code):
            code = 'other'
        totals[code,handler] += float(match[2])
    return totals


def verify(before,after):
    delta = counters(after)-counters(before)
    for (code,handler), count in sorted(delta.items()):
        print(f'code={code} handler={handler} delta={count:g}')
    if delta['500','subroute'] != 1:
        raise SystemExit('CHECK: expected exactly one subroute HTTP 500 increment')
    print('PASS: subroute 500 increased by one')


if __name__ == '__main__':
    verify(*(Path(path).read_text() for path in sys.argv[1:]))
