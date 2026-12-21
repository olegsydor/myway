#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$d/bridge.tgz" cp5_bridge.py bridge-host.sh config-cp5.alloy myway-backup-metrics.service myway-backup-metrics.timer
digest=$(shasum -a 256 "$d/bridge.tgz" | awk '{print $1}')
encoded=$(base64 <"$d/bridge.tgz" | tr -d '\r\n')
[[ "$digest" =~ ^[0-9a-f]{64}$ && "$encoded" =~ ^[A-Za-z0-9+/=]+$ ]]
ssh -t -o StrictHostKeyChecking=yes -o ConnectTimeout=10 myway "sudo bash -euc '
umask 077
stage=\$(mktemp -d /run/cp6-bridge.XXXXXXXXXX)
trap \"rm -rf -- \$stage\" EXIT
cd \"\$stage\"
echo $encoded | base64 -d >bridge.tgz
echo \"$digest  bridge.tgz\" | sha256sum -c -
tar -xzf bridge.tgz --no-same-owner
bash bridge-host.sh
'"
