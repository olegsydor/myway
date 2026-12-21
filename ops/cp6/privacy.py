"""Run only against the disposable local smoke stack."""
from pathlib import Path
import sys


def scan(markers, sources):
    if len(markers) < 8 or any(len(m) < 10 for m in markers):
        raise ValueError('incomplete markers')
    for name, raw in sources.items():
        if not raw.strip():
            raise ValueError('empty evidence: '+name)
        if any(m.encode() in raw for m in markers):
            raise ValueError('marker detected in '+name)


if __name__ == '__main__':
    root = Path(sys.argv[1])
    markers = (root/'markers').read_text().splitlines()
    files = {name: (root/name).read_bytes() for name in ['logs','metrics']}
    for service in (b'api-', b'db-', b'caddy-'):
        if service not in files['logs']:
            sys.exit('incomplete service logs')
    if b'caddy_http_request_duration_seconds_count' not in files['metrics']:
        sys.exit('missing edge metrics')
    scan(markers, files)
    if not any(line.startswith(b'caddy_http_request_duration_seconds_count{')
               and b'code="500"' in line and b'handler="subroute"' in line
               and float(line.split(b'}',1)[1].split()[0]) > 0
               for line in files['metrics'].splitlines()):
        sys.exit('Missing subroute 500 counter from smoke')
    print('Synthetic HTTP 500 recorded by Caddy.')
    print('No marker in captured service logs or raw edge metrics. Check cloud alerts separately.')
