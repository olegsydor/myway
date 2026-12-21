#!/bin/bash
# Run once from Terminal on the operator Mac.
set -euo pipefail
umask 077
ulimit -c 0
root=$(cd "$(dirname "$0")/.." && pwd)
base="$HOME/MyWay-Operations/stage-24/cp5"
archive="$base/cp5.3/tools/age-v1.4.0-linux-amd64.tar.gz"
sealed="$base/cp5.4-producers-01/backup.json.age"
identity="$base/cp5.3/myway-backup-key-001/identity.age"
ubuntu=ubuntu@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b
hash() { shasum -a 256 < "$1" | cut -d" " -f1; }
[[ $(hash "$archive") == 63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd ]]
[[ $(hash "$sealed") == ce5e54c52bc24249aabab3b1f4891b7c5aef276551efd253f583b9828b483679 ]]
[[ $(hash "$root/deploy/db-client.sh") == 2d23395e32c9cc1f5914e4ccf19a39d1199007e7995f852501b17c6a259b11bb ]]
docker image inspect "$ubuntu" >/dev/null
tmp=$(mktemp -d /tmp/mywaycp5.XXXXXXXX)
opts=(-o StrictHostKeyChecking=yes -o ConnectTimeout=10 -o ControlPath="$tmp/s")
stage=
cid=
cleanup() {
    if [[ -n "$cid" ]]; then docker rm -f "$cid" >/dev/null || echo "Check Docker cleanup" >&2; fi
    if [[ -n "$stage" ]]; then
        ssh "${opts[@]}" myway "rm -rf -- $stage" || echo "Check staging on server: $stage" >&2
    fi
    ssh "${opts[@]}" -O exit myway >/dev/null 2>&1 || :
    rm -rf -- "$tmp"
}
trap cleanup EXIT
trap 'echo "STOP: Mac launcher line $LINENO. Do not rerun blindly." >&2' ERR
trap 'exit 1' HUP INT TERM
mkdir "$tmp/pkg"
cd "$tmp/pkg"
tar -xOzf "$archive" age/age > age
[[ $(hash age) == 6626cb0c408c915ed7a0142e07a372407b7026acc851ae9850bdfed17f5707af ]]
cp "$root/scripts/cp5_backup.py" "$root/deploy/db-client.sh" "$root/deploy/cp5-first-run.sh" \
   "$root/deploy/systemd/myway-backup.service" "$root/deploy/systemd/myway-backup.timer" .
shasum -a 256 age cp5_backup.py db-client.sh myway-backup.service myway-backup.timer > SHA256SUMS
manifest=$(hash SHA256SUMS)
installer=$(hash cp5-first-run.sh)
ssh "${opts[@]}" -MNf myway
candidate=$(ssh "${opts[@]}" myway 'set -eu
test "$(hostname -s)" = myway-01
test "$(id -un)" = mywayadmin
test "$(findmnt -no FSTYPE -T /dev/shm)" = tmpfs
test "$(readlink -e /opt/myway/current)" = /opt/myway/releases/5180368
test ! -e /opt/myway-backup
umask 077
mktemp -d /dev/shm/cp5.XXXXXXXX')
[[ $candidate =~ ^/dev/shm/cp5\.[A-Za-z0-9]{8}$ ]]
stage=$candidate
echo 'Target myway-01, release 5180368. Transferring tools only.'
scp "${opts[@]}" -q ./* "myway:$stage/"
cid=$(docker run --rm -d --pull=never --platform linux/amd64 --network none --read-only \
  --cap-drop ALL --security-opt=no-new-privileges --log-driver none --ulimit core=0 \
  --user "$(id -u):$(id -g)" --tmpfs /work:rw,exec,nosuid,nodev,size=64m,mode=1777 \
  --mount "type=bind,src=$archive,dst=/tools.tar.gz,readonly" \
  --mount "type=bind,src=$identity,dst=/identity.age,readonly" \
  --mount "type=bind,src=$sealed,dst=/config.age,readonly" \
  "$ubuntu" sleep 600)
echo 'Mac only: enter recovery passphrase A. Do not enter any B2 key.'
docker exec -it "$cid" bash -ceu '
  umask 077
  mkdir /work/private
  cd /work/private
  tar -xzf /tools.tar.gz age/age
  echo "6626cb0c408c915ed7a0142e07a372407b7026acc851ae9850bdfed17f5707af  age/age" | sha256sum -c -
  age/age -d -o identity /identity.age
  age/age -d -i identity -o producers.json /config.age
  rm identity
'
docker exec "$cid" cat /work/private/producers.json | ssh "${opts[@]}" myway "umask 077; cat > $stage/backup.json"
docker rm -f "$cid" >/dev/null
cid=
echo 'Mac decryption container removed. Next: server sudo password if requested.'
ssh "${opts[@]}" -t myway "cd $stage && echo '$installer  cp5-first-run.sh' | sha256sum -c - && sudo /bin/bash $stage/cp5-first-run.sh $stage $manifest"
