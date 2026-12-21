#!/bin/bash
# Invoked as root by the operator launcher after checking the script digest.
set -euo pipefail
trap 'echo "STOP: installer line $LINENO" >&2' ERR
umask 077
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
stage=$1
manifest=$2
[[ $EUID == 0 && $(hostname -s) == myway-01 && $(uname -m) == x86_64 ]]
[[ $stage =~ ^/dev/shm/cp5\.[A-Za-z0-9]{8}$ && $(findmnt -no FSTYPE -T "$stage") == tmpfs ]]
[[ $(readlink -e /opt/myway/current) == /opt/myway/releases/5180368 ]]
[[ $(timedatectl show -p NTPSynchronized --value) == yes ]]
[[ $(docker inspect --format '{{.State.Status}} {{.Config.Image}}' myway-prod-db-1) == 'running postgres:17@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9' ]]
base=/opt/myway-backup
conf=/etc/myway/backup.json
units=/etc/systemd/system
for p in "$base" "$conf" "$units/myway-backup.service" "$units/myway-backup.timer" /var/lib/myway-backup; do
    if [[ -e $p || -L $p ]]; then echo "STOP existing $p"; exit 1; fi
done
for unit in myway-backup.service myway-backup.timer; do
    [[ $(systemctl show -p LoadState --value "$unit") == not-found ]]
done
tmp=$(mktemp -d /run/cp5-install.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
cd "$tmp"
for f in age cp5_backup.py db-client.sh myway-backup.service myway-backup.timer SHA256SUMS backup.json; do
    [[ -f $stage/$f && ! -L $stage/$f ]]
    install -m 0600 "$stage/$f" "$f"
done
rm -f "$stage/backup.json"
echo "$manifest  SHA256SUMS" | sha256sum -c -
sha256sum -c SHA256SUMS
echo '6626cb0c408c915ed7a0142e07a372407b7026acc851ae9850bdfed17f5707af  age' | sha256sum -c -
cmp db-client.sh /opt/myway/current/deploy/db-client.sh
/usr/bin/python3 -I -B - <<'PY'
import json,runpy
b=runpy.run_path('cp5_backup.py')
b['validate_config'](json.load(open('backup.json')))
b['check_space']('/var/lib')
print('Producer config, recipient and space PASS')
PY
mkdir -m 0700 "$base"
mkdir -m 0700 "$base/bin" "$base/deploy" "$base/scripts"
# Roll back files of this new installation only until systemd has loaded both units.
rollback() {
    rm -f "$units/myway-backup.service" "$units/myway-backup.timer" "$conf"
    rm -rf -- "$base"
    systemctl daemon-reload
}
trap 'rollback; rm -rf -- "$tmp"' EXIT
install -m 0700 age "$base/bin/age"
install -m 0600 cp5_backup.py "$base/scripts/"
install -m 0600 db-client.sh "$base/deploy/"
install -m 0600 backup.json "$conf"
"$base/bin/age" --version
systemd-analyze verify --man=no ./myway-backup.service ./myway-backup.timer
install -m 0644 myway-backup.service myway-backup.timer "$units/"
systemctl daemon-reload
[[ $(systemctl show -p LoadState --value myway-backup.service) == loaded ]]
[[ $(systemctl show -p LoadState --value myway-backup.timer) == loaded ]]
trap 'rm -rf -- "$tmp"' EXIT
cd /
rm -rf -- "$tmp"
echo "Installed. Timer remains disabled. Starting one production backup."
if ! systemctl start myway-backup.service; then
    systemctl show -p Result -p ExecMainStatus myway-backup.service
    if [[ -f /var/lib/myway-backup/status.json ]]; then cat /var/lib/myway-backup/status.json; fi
    echo "STOP: inspect status before retry. No automatic retry."
    exit 1
fi
cat /var/lib/myway-backup/status.json
[[ ! -e /var/lib/myway-backup/archive.age ]]
[[ $(systemctl show -p ActiveState --value myway-backup.timer) == inactive ]]
echo "FIRST BACKUP PASS. Local staging cleaned. Timer inactive."
