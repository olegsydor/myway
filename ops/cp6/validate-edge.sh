#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "${DOCKER_HOST:-$(docker context inspect "$(docker context show)" --format '{{.Endpoints.docker.Host}}')}" in
  unix://*) ;;
  *) echo 'Local Docker Desktop required'; exit 1;;
esac
sh edge-check.sh
image=$(docker image inspect --format '{{.Id}}' 5c3d51b50cbb)
printf '%s\n' "$image" | grep -Eq '^sha256:5c3d51b50cbb[0-9a-f]{52}$'
docker run --rm --pull=never --network=none \
  -e METRICS_URL=https://example.invalid/api/prom/push \
  -e METRICS_USER=12345 -e METRICS_TOKEN=synthetic-validation-only \
  -v "$PWD/config.alloy:/tmp/cp6.alloy:ro" "$image" validate /tmp/cp6.alloy
echo 'Alloy config validate PASS (offline)'
