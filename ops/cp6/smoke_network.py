"""Rewrite only the extracted smoke tree, before starting any containers."""
import ipaddress
import json
from pathlib import Path
import socket
import subprocess
import sys


def choose(subnets):
    used = [ipaddress.ip_network(x, strict=False) for x in subnets if x]
    for prefix in ('172.30', '172.29', '10.244', '10.198'):
        for n in [24] + [i for i in range(255, 0, -1) if i != 24]:
            candidate = ipaddress.ip_network(f'{prefix}.{n}.0/24')
            if not any(u.version == 4 and candidate.overlaps(u) for u in used):
                return str(candidate.network_address).rsplit('.', 1)[0]
    raise SystemExit('No free test subnet found')


def rewrite(root, prefix, http, https):
    if not (root/'input.tar').is_file() or (root/'.git').exists():
        raise SystemExit('Expected a disposable git archive')
    for rel in ('Dockerfile.prod', 'docker-compose.prod.yml', 'deploy/Caddyfile',
                'deploy/caddy-entrypoint.sh', 'deploy/smoke/check.py',
                'deploy/smoke/compose.yml', 'deploy/smoke/hsts.sh', 'deploy/smoke/run.sh'):
        path = root/rel
        source = path.read_text()
        path.write_text(source.replace('172.30.24.', prefix+'.')
                        .replace('18080', str(http)).replace('18443', str(https)))


def port(preferred):
    with socket.socket() as sock:
        try:
            sock.bind(('127.0.0.1', preferred))
        except OSError:
            sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


if __name__ == '__main__':
    ids = subprocess.check_output(['docker','network','ls','-q'], text=True).split()
    if not ids:
        sys.exit('No Docker network inventory')
    data = subprocess.check_output(['docker','network','inspect','--format',
                                    '{{json .IPAM.Config}}', *ids], text=True)
    prefix = choose([x.get('Subnet') for line in data.splitlines() for x in (json.loads(line) or [])])
    http, https = port(18080), port(18443)
    if http == https:
        sys.exit('Port collision, retry')
    rewrite(Path.cwd(), prefix, http, https)
    print(f'CP6 disposable network {prefix}.0/24, loopback ports {http}, {https}')
