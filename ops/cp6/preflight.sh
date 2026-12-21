#!/bin/sh
set -eu
result=0
for host in myway hp; do
  [ "$#" -eq 0 ] || [ "$1" = "$host" ] || continue
  echo "=== $host ==="
  if ssh -o BatchMode=no -o StrictHostKeyChecking=yes -o ConnectTimeout=8 "$host" sh -s -- "$host" <<'REMOTE'
set -eu
systemctl list-units --all --no-pager --no-legend | awk '$1 ~ /^(cp63|myway-|alloy)/ {print $1,$3,$4}'
find /opt /tmp "$HOME" -maxdepth 1 \( -name 'myway-cp63*' -o -name 'cp63*' \) -print
findmnt -rn -o TARGET | grep -E 'cp63|myway-cp6' || :
echo "Alloy processes: $(pgrep -xc alloy || :)"
if [ "$1" = myway ]; then
  df -P / /opt
  findmnt -T / -no SOURCE,FSTYPE
  findmnt -M /var/lib/docker -no SOURCE,FSTYPE || :
  ip route get 172.30.24.2
  systemctl list-timers --all --no-pager | grep myway || :
  command -v alloy || :
  ss -lnt | awk '$4 ~ /:(9180|12345)$/ {print $4}'
fi
REMOTE
  then echo "$host: checks finished"
  else echo "$host: incomplete (exit $?)" >&2; result=1
  fi
done
exit "$result"
