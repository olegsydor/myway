#!/bin/bash
# Prefetch the exact release without access to operational secrets or the running server.
set -euo pipefail
cd "$(dirname "$0")/.."
release=5180368da6cb815d9cc5ca8dda1db9054c25b2af
pg=postgres:17@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9
app=myway-cp5-drill:5180368
[[ $(git rev-parse --verify "$release^{commit}") == "$release" ]]
docker image inspect "$pg" >/dev/null 2>&1 || docker pull --platform linux/amd64 "$pg"
git archive "$release" Dockerfile.prod requirements.txt requirements-tested-lock.txt app alembic alembic.ini |
  docker build --platform linux/amd64 --label "org.opencontainers.image.revision=$release" -t "$app" -f Dockerfile.prod -
docker run --rm --network none --platform linux/amd64 --entrypoint postgres "$pg" --version
docker run --rm --network none --platform linux/amd64 --read-only --entrypoint python "$app" -B -c 'import asyncpg, sqlalchemy, fastapi, uvicorn'
docker image inspect "$app" --format 'Backend image {{.Id}}'
echo 'CP5 DRILL IMAGES READY'
