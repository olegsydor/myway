#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
# Only the public installation script is transported in the command.
digest=$(shasum -a 256 activate-host.sh | awk '{print $1}')
encoded=$(base64 <activate-host.sh | tr -d '\r\n')
[[ "$digest" =~ ^[0-9a-f]{64}$ && "$encoded" =~ ^[A-Za-z0-9+/=]+$ ]]
ssh -t -o StrictHostKeyChecking=yes -o ConnectTimeout=10 myway "sudo bash -euc '
umask 077
stage=\$(mktemp -d /run/cp6-enable.XXXXXXXXXX)
trap \"rm -rf -- \$stage\" EXIT
cd \"\$stage\"
echo $encoded | base64 -d >activate-host.sh
echo \"$digest  activate-host.sh\" | sha256sum -c -
bash activate-host.sh
'"
