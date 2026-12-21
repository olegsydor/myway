#!/bin/bash
set -Eeuo pipefail
export LC_ALL=C
umask 077
die() { echo "STOP: $*" >&2; exit 1; }
[[ $EUID == 0 && $(hostname -s) == myway-01 ]] || die 'host mismatch'
stage=$PWD
exec 9>>/run/lock/myway-release.lock
flock -n 9 || die 'release lock busy'
cd /opt/myway/current
release=5180368da6cb815d9cc5ca8dda1db9054c25b2af
[[ $(pwd -P) == /opt/myway/releases/5180368 && $(cat RELEASE_SHA) == "$release" ]] || die 'release changed'
old=f656ee37901e6020e7663c8119c74a4f35d83f4772641cbb413b8d4ed4223e4f
new=cccd6baf3bfe159f8989cccb64411527a0a839e343d0879b2fd4c69b5bed66a3
echo "$old  deploy/Caddyfile" | sha256sum -c -
echo "$new  $stage/deploy/Caddyfile" | sha256sum -c -
echo '6a21258550e519c86ce4ad8a85a079b211f68ae52b2ef67c78c410e7e41f4c05  docker-compose.prod.yml' | sha256sum -c -
dir=/etc/myway/cp6-edge
[[ ! -e "$dir" && ! -L "$dir" ]] || die 'override already exists'
ip route get 172.30.24.2 | grep -q 'src 172.30.24.128 ' || die 'bridge source changed'
[[ -z $(ss -ltnH 'sport = :9180') ]] || die '9180 in use on host'
proxy=myway-prod-caddy-1
idstate() { docker inspect -f '{{.Id}} {{.State.StartedAt}} {{.State.Health.Status}}' "$1"; }
api=$(idstate myway-prod-api-1)
db=$(idstate myway-prod-db-1)
[[ $api == *" healthy" && $db == *" healthy" ]] || die 'API or database unhealthy'
image=$(docker inspect -f '{{.Image}}' "$proxy")
[[ $image == sha256:b85fa5e6c8e248bedab61fb603656272c75ef155137d5a95d2a6905f5769ff77 ]] || die 'edge image changed'
[[ $(docker exec "$proxy" sha256sum /etc/caddy/Caddyfile | cut -d' ' -f1) == "$old" ]] || die 'running configuration changed'
[[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$proxy") == /opt/myway/current/docker-compose.prod.yml ]] || die 'unexpected Compose inputs'
compose=(docker compose --project-name myway-prod --env-file /etc/myway/production.env --file docker-compose.prod.yml)
override=(--file "$dir/compose.yml")
edgeup=(up -d --no-deps --no-build --pull never --force-recreate caddy)
public() {
  local url=https://mywaygraph.com
  local opts=(--noproxy '*' --max-time 5 -fsS --resolve mywaygraph.com:443:127.0.0.1)
  curl "${opts[@]}" "$url/" | grep -F '<title>My Way</title>' >/dev/null || return 1
  curl "${opts[@]}" "$url/api/health" | grep -Fx '{"status":"ok","environment":"production","database":"ok"}' >/dev/null || return 1
  curl "${opts[@]}" "$url/metrics" | grep -F '<title>My Way</title>' >/dev/null || return 1
}
wait_web() {
  for i in {1..15}; do if public 2>/dev/null; then return 0; fi; sleep 1; done
  return 1
}
public || die 'baseline web check failed'
# Only the four public Caddy environment keys leave the inspection pipeline.
docker inspect "$proxy" | python3 -c '
import json,sys
c=json.load(sys.stdin)[0]
env=dict(x.split("=",1) for x in c["Config"]["Env"])
assert env["PUBLIC_ORIGIN"]=="https://mywaygraph.com"
assert env["CADDY_WWW_SITE"]=="www.mywaygraph.com"
assert env["MYWAY_HSTS_MAX_AGE"] in ("300","31536000")
assert not env["CADDY_TLS_DIRECTIVE"]
assert set(c["HostConfig"]["PortBindings"])=={"80/tcp","443/tcp"}
assert {m["Destination"]:m.get("Name") for m in c["Mounts"]}=={"/config":"myway-prod_caddy_config","/data":"myway-prod_caddy_data"}
for k in ["PUBLIC_ORIGIN","CADDY_WWW_SITE","CADDY_TLS_DIRECTIVE","MYWAY_HSTS_MAX_AGE"]:
    print(k+"="+env[k])
' > "$stage/edge.env"
docker run --rm --pull=never --network none --env-file "$stage/edge.env" -v "$stage/deploy/Caddyfile:/etc/caddy/Caddyfile:ro" "$image" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
changed=0
finish() {
  local rc=$?
  trap - EXIT INT TERM HUP
  set +e
  if (( rc != 0 )); then
    if (( changed )); then
      echo 'Reverting Caddy to the original Compose file'
      if "${compose[@]}" "${edgeup[@]}" && wait_web; then echo 'Rollback web check PASS'
      else echo 'ROLLBACK INCOMPLETE: check Caddy immediately'; exit 1; fi
    fi
    rm -f -- "$dir/compose.yml" "$dir/Caddyfile"
    rmdir -- "$dir"
  fi
  exit "$rc"
}
mkdir -m 0700 "$dir"
trap finish EXIT
trap 'exit 130' INT TERM HUP
install -m 0644 "$stage/deploy/Caddyfile" "$dir/Caddyfile"
cat >"$dir/compose.yml" <<'YAML'
services:
  caddy:
    volumes:
      - /etc/myway/cp6-edge/Caddyfile:/etc/caddy/Caddyfile:ro
YAML
"${compose[@]}" "${override[@]}" config --format json | python3 -c '
import json,sys,subprocess
c=json.load(sys.stdin)["services"]["caddy"]
assert subprocess.check_output(["docker","image","inspect","-f","{{.Id}}",c["image"]],text=True).strip()==sys.argv[1]
assert c["environment"]==dict(row.rstrip("\n").split("=",1) for row in open(sys.argv[2]))
assert sorted((p["host_ip"],int(p["published"]),p["target"],p["protocol"]) for p in c["ports"])==[("0.0.0.0",80,80,"tcp"),("0.0.0.0",443,443,"tcp")]
assert c["networks"]["proxy"]["ipv4_address"]=="172.30.24.2"
assert {v["target"]:v["source"] for v in c["volumes"]}=={"/data":"caddy_data","/config":"caddy_config","/etc/caddy/Caddyfile":"/etc/myway/cp6-edge/Caddyfile"}
assert any(v["target"]=="/etc/caddy/Caddyfile" and v.get("read_only") for v in c["volumes"])
' "$image" "$stage/edge.env"
echo 'Baseline and candidate validation PASS. Recreating only Caddy.'
changed=1
"${compose[@]}" "${override[@]}" "${edgeup[@]}"
wait_web || die 'web check failed'
[[ $(docker inspect -f '{{.Image}}' "$proxy") == "$image" ]] || die 'image changed'
[[ $(docker exec "$proxy" sha256sum /etc/caddy/Caddyfile | cut -d' ' -f1) == "$new" ]] || die 'Caddyfile mismatch'
[[ $(idstate myway-prod-api-1) == "$api" && $(idstate myway-prod-db-1) == "$db" ]] || die 'backend state changed'
docker inspect "$proxy" | python3 -c 'import json,sys; assert set(json.load(sys.stdin)[0]["HostConfig"]["PortBindings"])=={"80/tcp","443/tcp"}'
runuser -u alloy -- curl --noproxy '*' --max-time 5 -fsS http://172.30.24.2:9180/metrics | grep '^caddy_http_request_duration_seconds_count{' | grep 'handler="subroute"' | grep 'code="200"' >/dev/null
echo 'CP6 EDGE PASS | TLS, frontend, API, DB health OK | private metrics readable by alloy | API and DB unchanged'
