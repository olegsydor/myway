#!/bin/sh
set -eu
pkg=$(cd "$(dirname "$0")" && pwd)
repo=${1:-"$HOME/Projects/myway"}
docker info >/dev/null
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
git -C "$repo" archive HEAD > "$d/input.tar"
tar -xf "$d/input.tar" -C "$d"
cd "$d"
if ! git apply --reverse --check "$pkg/edge.patch" 2>/dev/null; then
  git apply "$pkg/edge.patch"
fi
git apply "$pkg/smoke.patch"
cp "$pkg/privacy.py" deploy/smoke/
python3 -B "$pkg/smoke_network.py"
sh deploy/smoke/run.sh clean
