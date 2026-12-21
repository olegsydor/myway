#!/bin/bash
# Run on the Mac. No Grafana secrets or live application changes.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
case "${DOCKER_HOST:-$(docker context inspect "$(docker context show)" --format '{{.Endpoints.docker.Host}}')}" in
  unix://*) ;;
  *) echo "Local Docker Desktop required"; exit 1 ;;
esac
image=$(docker image inspect --format '{{.Id}}' 5c3d51b50cbb)
[[ "$image" =~ ^sha256:5c3d51b50cbb[0-9a-f]{52}$ ]]
test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$image")" = linux/amd64
d=$(mktemp -d)
cid=
remote=
cleanup() {
  if [ -n "$cid" ]; then docker rm -v "$cid" >/dev/null || echo 'Check stopped extraction container'; fi
  if [[ "$remote" =~ ^/tmp/myway-cp6\.[A-Za-z0-9]{10}$ ]]; then
    ssh -o StrictHostKeyChecking=yes myway "rm -f -- '$remote/bundle.tgz'; rmdir -- '$remote'" || echo "Check staging $remote"
  fi
  rm -rf -- "$d"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
cid=$(docker create --pull=never --network none "$image" --version)
docker cp -L "$cid:/bin/alloy" "$d/alloy"
docker rm -v "$cid" >/dev/null
cid=
sha=4b6c99d2c688c8a693731217f40d58fa9dcf12eac506df6125a5b2304a2968ab
echo "$sha  $d/alloy" | shasum -a 256 -c -
cp config.alloy myway-alloy.service wal.mount.in check-mount.sh install-host.sh "$d/"
COPYFILE_DISABLE=1 tar -czf "$d/bundle.tgz" -C "$d" alloy config.alloy myway-alloy.service wal.mount.in check-mount.sh install-host.sh
digest=$(shasum -a 256 "$d/bundle.tgz" | awk '{print $1}')
[[ "$digest" =~ ^[0-9a-f]{64}$ ]]
remote=$(ssh -o StrictHostKeyChecking=yes -o ConnectTimeout=10 myway 'set -e; echo "Target: $(hostname -s)" >&2; test "$(hostname -s)" = myway-01; test "$(uname -m)" = x86_64; mktemp -d /tmp/myway-cp6.XXXXXXXXXX')
[[ "$remote" =~ ^/tmp/myway-cp6\.[A-Za-z0-9]{10}$ ]]
scp -o StrictHostKeyChecking=yes "$d/bundle.tgz" "myway:$remote/bundle.tgz"
ssh -t -o StrictHostKeyChecking=yes myway "sudo bash -euc '
umask 077
stage=\$(mktemp -d /var/tmp/myway-cp6.XXXXXXXXXX)
trap \"rm -rf -- \$stage\" EXIT
cd \"\$stage\"
cp $remote/bundle.tgz .
echo \"$digest  bundle.tgz\" | sha256sum -c -
tar -xzf bundle.tgz --no-same-owner
bash install-host.sh
'"
