#!/bin/sh
# Only a disposable Caddy pair. No CP5 network, database, account or token.
set -eu
pkg=$(cd "$(dirname "$0")" && pwd)
repo="$HOME/Projects/myway"
case "${DOCKER_HOST:-$(docker context inspect "$(docker context show)" --format '{{.Endpoints.docker.Host}}')}" in
  unix://*) ;;
  *) echo "Local Docker Desktop required"; exit 1;;
esac
docker info >/dev/null
d=$(mktemp -d)
name=cp6-edge-$(python3 -c 'import secrets; print(secrets.token_hex(8))')
net= api= edge=
cleanup() {
  status=$?
  trap - EXIT INT TERM
  for id in "$edge" "$api"; do
    if [ -n "$id" ]; then docker rm -fv "$id" >/dev/null || status=1; fi
  done
  if [ -n "$net" ]; then docker network rm "$net" >/dev/null || status=1; fi
  rm -rf "$d"
  if docker ps -aq --filter "label=cp6.probe=$name" | grep -q . || docker network inspect "$name" >/dev/null 2>&1; then
    echo "Check remaining resources: $name"; status=1
  else
    echo "Probe containers and network absent"
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
cd "$d"
mkdir deploy
git -C "$repo" show HEAD:deploy/Caddyfile >deploy/Caddyfile
if ! git apply --reverse --check "$pkg/edge.patch" 2>/dev/null; then
  git apply "$pkg/edge.patch"
fi
image=$(git -C "$repo" show HEAD:deploy/Dockerfile.frontend | awk '/^FROM caddy:/ {print $2}')
test "$image" = 'caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0'
echo "Starting $name"
cat >backend <<'CADDY'
:8000 {
  respond /ok "ok" 200
  respond /error "synthetic" 500
  respond 404
}
CADDY
net=$(docker network create --label "cp6.probe=$name" "$name")
api=$(docker run -d --platform linux/amd64 --label "cp6.probe=$name" --network "$name" --network-alias api -v "$d/backend:/etc/caddy/Caddyfile:ro" "$image" caddy run --config /etc/caddy/Caddyfile)
edge=$(docker run -d --platform linux/amd64 --label "cp6.probe=$name" --network "$name" -p 127.0.0.1::18443 -e PUBLIC_ORIGIN=https://localhost:18443 -e CADDY_TLS_DIRECTIVE='tls internal' -e CADDY_WWW_SITE=http://www.disabled.invalid -e MYWAY_VALIDATED_HSTS_MAX_AGE=0 -v "$d/deploy/Caddyfile:/etc/caddy/Caddyfile:ro" "$image" caddy run --config /etc/caddy/Caddyfile)
port=$(docker port "$edge" 18443/tcp)
request() {
  curl --noproxy '*' --silent --max-time 4 --cacert root.crt --connect-to "localhost:18443:$port" -o body -w '%{http_code}' "https://localhost:18443/api/$1"
}
n=0
until docker exec "$edge" cat /data/caddy/pki/authorities/local/root.crt >root.crt 2>/dev/null && [ "$(request ok)" = 200 ] && [ "$(cat body)" = ok ]; do
  n=$((n+1))
  if [ "$n" -ge 15 ]; then docker logs --tail 5 "$edge" 2>&1; exit 1; fi
  sleep 1
done
metrics() {
  docker exec "$edge" wget -qO- http://127.0.0.1:9180/metrics
}
metrics >before
code=$(request error)
echo "Synthetic API returned HTTP $code"
test "$code" = 500 && test "$(cat body)" = synthetic || exit 1
metrics >after
python3 -B "$pkg/edge_delta.py" before after
