#!/bin/sh
set -eu
m=/var/lib/myway-alloy
img=/var/lib/myway-monitoring/wal.img
test -f "$img" && test ! -L "$img" || exit 1
test "$(stat -c '%u:%g:%a:%s' "$img")" = 0:0:600:536870912
test "$(( $(stat -c %b "$img") * 512 ))" -ge 536870912
test "$(findmnt -M "$m" -n -o FSTYPE)" = ext4
dev=$(findmnt -M "$m" -n -o SOURCE)
test "$(losetup -n -O BACK-FILE "$dev")" = "$img"
test "$(findmnt -M "$m" -n -o UUID)" = "$(cat /etc/myway-alloy/wal.uuid)"
test -s /etc/myway-alloy/wal.uuid
flags=$(findmnt -M "$m" -n -o OPTIONS)
for f in rw nosuid nodev noexec; do
  case ",$flags," in *,"$f",*) ;; *) exit 1 ;; esac
done
echo 'Alloy mount identity and capacity OK'
