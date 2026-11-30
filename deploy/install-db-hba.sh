#!/bin/sh
# Run as the PostgreSQL OS user. Read the replacement from stdin.
set -eu
target=${1:?Specify the active HBA file from SHOW hba_file}
case "$target" in /*) ;; *) echo "HBA path must be absolute" >&2; exit 1 ;; esac
test -f "$target" && test ! -L "$target" && test -O "$target"
umask 077
staged=$(mktemp "$target.myway.XXXXXXXX")
trap 'rm -f "$staged"' EXIT
trap 'exit 1' HUP INT TERM
cat > "$staged"
test -s "$staged"
chmod --reference="$target" "$staged"
chgrp --reference="$target" "$staged"
mv -fT -- "$staged" "$target"
