#!/bin/bash
set -Eeuo pipefail
export LC_ALL=C
umask 077
trap 'echo "Stopped at line $LINENO. Do not delete or overwrite existing files." >&2' ERR
die() { echo "STOP: $*" >&2; exit 1; }
[[ $EUID == 0 && $(hostname -s) == myway-01 && $(uname -m) == x86_64 ]] || die 'unexpected host'
[[ "$(findmnt -M / -no SOURCE,FSTYPE)" =~ ^/dev/sda1[[:space:]]+ext4$ ]] || die 'root filesystem changed'
[[ "$(findmnt -T /var/lib -no TARGET)" == / ]] || die 'unexpected /var/lib mount'
[[ "$(df -B1 --output=avail /var/lib | tail -1)" -gt 4294967296 ]] || die 'free space below 4 GiB'
for cmd in systemd-escape systemd-analyze losetup mkfs.ext4 fallocate blkid useradd flock runuser; do command -v "$cmd" >/dev/null; done
exec 9>/run/lock/myway-cp6.lock
flock -n 9 || die 'another CP6 install is running'
echo '4b6c99d2c688c8a693731217f40d58fa9dcf12eac506df6125a5b2304a2968ab  alloy' | sha256sum -c -
bin=/usr/local/bin/myway-alloy
conf=/etc/myway-alloy
base=/var/lib/myway-monitoring
mnt=/var/lib/myway-alloy
img=$base/wal.img
mountunit=$(systemd-escape --path --suffix=mount "$mnt")
units=/etc/systemd/system
for path in "$bin" "$conf" "$base" "$mnt" "$units/$mountunit" "$units/myway-alloy.service" /usr/bin/alloy /usr/local/bin/alloy; do
  [[ ! -e "$path" && ! -L "$path" ]] || die "existing path $path"
done
if getent passwd alloy >/dev/null || getent group alloy >/dev/null; then die 'alloy account already exists'; fi
[[ -z "$(ss -ltnH 'sport = :12345')" ]] || die 'port 12345 busy'
[[ -z "$(systemctl list-unit-files --no-legend alloy.service myway-alloy.service "$mountunit")" ]] || die 'unit exists'
[[ -z "$(systemctl list-units --no-legend --all alloy.service myway-alloy.service "$mountunit")" ]] || die 'unit loaded'
test -d /usr/local/bin
echo "Release: $(readlink -f /opt/myway/current)"
sha256sum /opt/myway/current/deploy/Caddyfile
ip route get 172.30.24.2 | head -1
chmod 0755 alloy
./alloy --version
export METRICS_URL=https://example.invalid/api/prom/push METRICS_USER=12345 METRICS_TOKEN=synthetic-validation-only
./alloy validate config.alloy
echo 'Native config validation PASS'
# All persistent paths below belong exclusively to CP6.
install -m 0755 alloy "$bin"
install -d -m 0755 "$conf"
install -m 0644 config.alloy "$conf/"
install -m 0700 check-mount.sh "$conf/"
install -m 0644 wal.mount.in "$units/$mountunit"
install -m 0644 myway-alloy.service "$units/"
systemd-analyze verify "$units/$mountunit" "$units/myway-alloy.service"
useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin alloy
(cd / && runuser -u alloy -- "$bin" validate "$conf/config.alloy")
mkdir -m 0700 "$base" "$mnt"
# Create a new regular file in the new root-only directory. Never format a device.
(set -C; : > "$img")
[[ -f "$img" && ! -L "$img" && $(stat -c '%u:%g:%a:%h:%s' "$img") == 0:0:600:1:0 ]] || die 'unexpected backing file'
fallocate -l 536870912 "$img"
[[ $(stat -c %s "$img") == 536870912 && $(stat -c %b "$img") -ge 1048576 ]] || die 'reservation failed'
mkfs.ext4 -q -F -m 0 -E nodiscard,lazy_itable_init=0,lazy_journal_init=0 "$img"
blkid -p -s UUID -o value "$img" > "$conf/wal.uuid"
test -s "$conf/wal.uuid"
systemctl daemon-reload
systemctl start "$mountunit"
trap 'systemctl stop "$mountunit"' EXIT
sh "$conf/check-mount.sh"
chmod 0711 "$mnt"
install -d -o alloy -g alloy -m 0700 "$mnt/data"
runuser -u alloy -- test -w "$mnt/data"
systemctl stop "$mountunit"
trap - EXIT
if mountpoint -q "$mnt" || systemctl is-active --quiet myway-alloy.service || systemctl is-enabled --quiet myway-alloy.service; then die 'unexpected activation'; fi
echo 'CP6 PREPARATION PASS | 512 MiB reserved | mount stopped | Alloy disabled and inactive'
