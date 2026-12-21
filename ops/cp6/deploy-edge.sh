#!/bin/bash
# Run on the operator's Mac. Only the release-specific override is deployed.
set -euo pipefail
cd "$(dirname "$0")"
pkg=$PWD
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
mkdir "$d/deploy"
git -C "$HOME/Projects/myway" show 5180368da6cb815d9cc5ca8dda1db9054c25b2af:deploy/Caddyfile > "$d/deploy/Caddyfile"
cd "$d"
git apply "$pkg/edge.patch"
echo 'cccd6baf3bfe159f8989cccb64411527a0a839e343d0879b2fd4c69b5bed66a3  deploy/Caddyfile' | shasum -a 256 -c -
cp "$pkg/edge-host.sh" .
COPYFILE_DISABLE=1 tar --no-xattrs -czf edge.tgz edge-host.sh deploy/Caddyfile
digest=$(shasum -a 256 edge.tgz | awk '{print $1}')
encoded=$(base64 <edge.tgz | tr -d '\r\n')
[[ "$digest" =~ ^[0-9a-f]{64}$ && "$encoded" =~ ^[A-Za-z0-9+/=]+$ ]]
ssh -t -o StrictHostKeyChecking=yes -o ConnectTimeout=10 myway "sudo bash -euc '
umask 077
stage=\$(mktemp -d /run/cp6-edge.XXXXXXXXXX)
trap \"rm -rf -- \$stage\" EXIT
cd \"\$stage\"
echo $encoded | base64 -d >edge.tgz
echo \"$digest  edge.tgz\" | sha256sum -c -
tar -xzf edge.tgz --no-same-owner
bash edge-host.sh
'"
