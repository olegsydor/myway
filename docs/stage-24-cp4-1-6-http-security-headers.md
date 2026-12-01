# Stage 24 — CP4.1.6 · HTTP Security Headers

**Completed and production accepted on 2026-12-01.** Baseline Git
`0e5faf55f65fcef7b56475beda2aacc0cf1c5473`. The active production release is
`22a54260eba7b4a570be84b55bd1be7de52fa7a6`. Alembic remains at `a24b01e4b901`.

## Audit and policy

CP4.1.6.1 reproduced four identical duplicate fields on ordinary proxied API
responses. The Caddy route set its fields before the reverse proxy forwarded
the corresponding FastAPI fields. Early auth middleware responses and the
unhandled application 500 only received the edge copy. HTML and static assets
had validators without an explicit cache directive. The audit found no API
response permitting sensitive response caching on the inspected edge paths.

Caddy 2.11.9 now applies deferred response-header replacement after upstream
headers arrive. Its error routes set the same policy and preserve the default
empty error body and original status. The original request URI is restored
before the error matcher runs, so both `/api` and `/api/*` retain no-store.
The SPA route sets HTML no-cache after rewriting to `/index.html`, so the
policy applies to conditional 304 as well. The direct ASGI response boundary
wraps FastAPI's error middleware and handles early returns and unhandled 500s
without catching exceptions or changing authentication or their response bodies.
The redundant entitlements header assignment was removed.

### HSTS configuration safety

The final review found that Caddy previously interpolated the unvalidated age
directly into the header. A public age or extra directives could therefore
reach the private HTTPS profile. The candidate image now runs
`deploy/caddy-entrypoint.sh` before Caddy on every start or recreation.
It selects a profile by exact origin, verifies compatible TLS and www
settings, and rejects invalid input with exit code 78 before starting Caddy.
The entrypoint overwrites `MYWAY_VALIDATED_HSTS_MAX_AGE` with the allowed
value. The Caddyfile uses that internal variable exclusively.

| Setting | Private | Public CP4.3 |
| --- | --- | --- |
| `PUBLIC_ORIGIN` | Exactly `https://localhost:18443` | Exactly `https://mywaygraph.com` |
| `CADDY_TLS_DIRECTIVE` | Exactly `tls internal` | Empty or omitted |
| `CADDY_WWW_SITE` | Exactly `http://www.disabled.invalid` | Disabled site or `www.mywaygraph.com` |
| `MYWAY_HSTS_MAX_AGE` | Omitted or exactly `0` | Explicitly `300` or `31536000`, subject to the separate promotion approval |

The private default is `0`. An explicit empty age is rejected in either
profile. A missing public age is rejected even when Compose supplies its
default `0`. The allowlist rejects signed, padded, whitespace-containing,
malformed and unsupported ages and strings containing extra directives.
`includeSubDomains` and `preload` never enter the header. There is no HSTS
on plaintext, in development or in FastAPI.

The smoke startup matrix exercises the image's default command with 33 invalid
configurations and requires exit 78 with the expected HSTS validation reason. It
covers private `300` and `31536000`, public omission and `0`, negative and
unsupported values, explicit empty, surrounding whitespace, leading zeros,
raw header values, arbitrary text, extra directives, invalid origins, and
conflicting TLS and www settings. Private omission and explicit `0` both
produce `max-age=0` in the adapted config, even with a conflicting internal
variable supplied. Live private Compose and local-CA public tests verify the
headers actually served on HTTP/1.1 and HTTP/2.
The preflight also rejected three resolved Compose cases with exit 78:
private explicit empty age, private age `31536000` and public missing age.
Separate offline startup probes rejected a leading tab, trailing LF and CR,
and the alternate numeric forms `0.0` and `+0`.

| Field | Caddy HTTPS boundary | Direct FastAPI |
| --- | --- | --- |
| Strict-Transport-Security | Exactly one. Private `max-age=0`. Public initially `max-age=300`, then `31536000` after separate acceptance. | Absent in development and production. |
| X-Content-Type-Options | Exactly one `nosniff`. | Exactly one `nosniff`. |
| Referrer-Policy | Exactly one `no-referrer`. | Exactly one `no-referrer`. |
| X-Frame-Options | Exactly one `DENY`. | Existing direct API behavior. |
| Cache-Control | Exactly one `no-store` for API, one `no-cache` for HTML and SPA fallback. No new policy on JS, CSS, or other static assets. | Exactly one `no-store`, including errors. |
| Server, Via | Remove Server on configured HTTPS handlers and explicit redirects. Preserve Via on proxy responses. | Uvicorn metadata stays internal. |
| Set-Cookie, Content-Disposition and representation metadata | Forward application fields and preserve individual cookies. Static MIME and validators remain file-server behavior. | Application owns cookie attributes, download names and representation metadata. |
| CORS, CSP, Permissions-Policy, COOP, CORP, COEP, Pragma, Expires | No field added. | No field added. |

The automatic plaintext HTTP-to-HTTPS redirect is Caddy's built-in route and
can carry `Server: Caddy`. It carries no HSTS. The explicit HTTPS `www`
redirect remains a 301 and preserves the request path and query. Private HTTPS
maps host `127.0.0.1:18443` to container `18443`. Port 18080 remains loopback
and maps to container 80.

### Raw HTTPS health examples

Selected HTTP/2 fields below preserve cardinality. The first capture is from
the isolated audit stack before the changes. The second records the accepted
private policy.

```http
HTTP/2 200
cache-control: no-store
cache-control: no-store
content-type: application/json
referrer-policy: no-referrer
referrer-policy: no-referrer
server: uvicorn
strict-transport-security: max-age=31536000
strict-transport-security: max-age=31536000
via: 1.1 Caddy
x-content-type-options: nosniff
x-content-type-options: nosniff
x-frame-options: DENY
```

Selected response fields from the private SPA fallback over HTTP/1.1:

```http
HTTP/1.1 200 OK
Cache-Control: no-cache
Content-Type: text/html; charset=utf-8
Etag: "dn69go6dot87-co"
Last-Modified: Fri, 27 Nov 2026 20:04:10 GMT
Referrer-Policy: no-referrer
Strict-Transport-Security: max-age=0
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
```

```http
HTTP/2 200
cache-control: no-store
content-type: application/json
referrer-policy: no-referrer
strict-transport-security: max-age=0
via: 1.1 Caddy
x-content-type-options: nosniff
x-frame-options: DENY
```

## Acceptance matrix

Every private HTTPS row checks exact field cardinality and absence of
`Server` and `Access-Control-Allow-Origin` in the raw fields of HTTP/1.1 and
HTTP/2. The public profile is checked separately using local certificates and
curl connection overrides for the real apex and www names.

| Response | Status | Expected cache and representation |
| --- | --- | --- |
| Index and SPA fallback | 200 | One no-cache, HTML, ETag and Last-Modified. |
| HTML conditional request | 304 | One no-cache, original ETag, empty representation body. |
| Hashed JS, CSS and non-versioned favicon | 200 | Existing cache policy, validators and asset MIME types. |
| Health, including foreign Origin | 200 | One no-store, production health JSON, no CORS permission. |
| Health while database is stopped | 503 | One no-store, unavailable JSON. |
| CSRF and Login | 200 | One no-store, JSON, expected cookie names and attributes. |
| Graph, layouts and workspace, entitlements | 200 | One no-store, scoped graph and workspace JSON, expected plan. |
| Export | 200 | One no-store, graph JSON and attachment filename. |
| Graph without authentication | 401 | One no-store, authentication-required JSON. |
| Foreign Origin on Login | 403 | One no-store, origin-failed JSON. |
| Authenticated Graph without session CSRF header | 403 | One no-store, handled CSRF-failed JSON from auth dependency. |
| Auth payload over 16 KiB | 413 | One no-store, request-too-large JSON. |
| Unsupported auth content type | 415 | One no-store, JSON-required JSON. |
| Layout with invalid identifier | 422 | One no-store, validation JSON. |
| Bare API prefix and unknown API route | 404 | One no-store, Not Found JSON. |
| Synthetic unhandled application error | 500 | One no-store, original text/plain error body. |
| Synthetic two-cookie response | 200 | One no-store and two individual Set-Cookie fields. |
| Caddy upstream unavailable | 502 | One no-store, empty body and Caddy HTTPS policy. |
| Private HTTP-to-HTTPS redirect | 308 | Exact HTTPS Location including port, path and query. No HSTS. |
| Public HTTP redirect and HTTPS www redirect | 308 and 301 | Exact Location and HTTPS-only HSTS. |

Development direct-API regression uses ASGI transport against the real app
with a synthetic failing dependency. The smoke checks the production app
directly on container loopback with healthy API, 404, early 403 and unhandled
500. The smoke routes exist only in the local Compose override and never ship
in the production application image.

### Regression results

| Check | Accepted baseline | CP4.1.6 |
| --- | --- | --- |
| Complete backend suite on PostgreSQL 17 | 192/192 | 193/193, including the new direct header regression test. |
| macOS frontend suite, Node 24 | 302/302 | 302/302. |
| Linux frontend suite, pinned Node image | 301/302 | 301/302. Known `applicationMenu.test.ts:105` failure reproduced. |
| Frontend build | Passing | TypeScript and Vite passed. Production Docker frontend build also passed. |
| Frontend lint | Existing warnings | Exit 0, 14 warnings on the unchanged frontend tree. |

Both the clean-volume and existing-volume disposable smoke runs passed.
The smoke covers application login and logout, cookie attributes,
workspace layout positions and annotation persistence through the API,
Export and Restore/Replace, including the failure atomicity case. Local
public-profile acceptance used the unmodified config for offline validation
and a local CA for live HTTP/1.1 and HTTP/2 tests. The tested HSTS ages were
`0`, `300` and `31536000`. Host routing used curl connection overrides with
loopback ports. The test used neither public DNS nor public ACME.

The application browser check signed in with the synthetic account, opened a
deep link, and verified graph nodes, SVG edges and text annotations. It
dragged a node, edited the annotation, saved through the UI, checked the
server's persisted coordinates and text, and reloaded the same SPA path.
Export, Restore/Replace and logout were exercised by the end-to-end HTTPS
smoke client.

A separate Chromium cache fixture opened a single deep-link tab, switched
its synthetic assets from release A to release B and then rolled back to A.
Reload served the active release at both transitions. Before reload, a request
for the missing old JS asset returned SPA HTML. Asset deployment behavior is
unchanged.

## Private rollout after approval

1. Verify operator recovery access, production health, host resources and the
   running DB container and volume identity. Acquire the existing
   `/run/lock/myway-release.lock` under the production release procedure.
   Record the current release path, release marker, backend and Caddy image IDs.
   Use the same `myway-prod` Compose project for the live and candidate paths.
2. Create a protected backup directory with mode 0700. Use
   `python3 scripts/backup_restore.py backup "$backup_dir" --production-env /etc/myway/production.env`
   from the live release. Verify SHA-256 independently and run
   `restore-test` against the exact generated directory containing
   `database.dump` and `database.dump.sha256`, with the pinned PostgreSQL
   image. Confirm cleanup and health. Keep production backups on the host
   under existing controls. See the
   [deployment runbook](stage-24-checkpoint-2-runbook.md) for the backup gate.
3. On the release workstation, archive the approved Git SHA with
   `git archive`, compute its SHA-256, and deliver by SCP through the
   established approved SSH channel. Verify the received checksum. Extract
   under `/opt/myway/releases/<short-sha>`, restore normal release permissions
   and executable bits if using a restrictive umask, and write the full SHA
   to `RELEASE_SHA`. Retain the previous release and images.
4. Save a mode-0600 backup of the protected env without printing its contents.
   The candidate env differs only in `MYWAY_RELEASE=<candidate-tag>` and
   explicit `MYWAY_HSTS_MAX_AGE=0`. Preserve
   `PUBLIC_ORIGIN=https://localhost:18443`, `CADDY_TLS_DIRECTIVE=tls internal`,
   `CADDY_WWW_SITE=http://www.disabled.invalid`, and
   `REGISTRATION_ENABLED=false`. Keep the existing private Compose override
   and protected env ownership and permissions. No additional secrets are
   required. The default age is 0 if unset.
5. Define `candidate` using the candidate's absolute Compose file, the
   existing private override as the second file, the protected candidate env
   and project `myway-prod`. Run `candidate config --quiet` and
   `candidate build api caddy`. From the candidate checkout, before stopping
   the current services, run:

   ```sh
   candidate config --format json | python3 deploy/caddy-preflight.py
   ```

   Keep the rendered config in the pipe because it contains secrets. The
   helper passes only the four non-secret edge settings and the resolved
   candidate image tag to an ephemeral container. It uses the image's
   production entrypoint, `--pull=never`, `--network none`, no published
   ports, and no live service or volume mounts. A nonzero exit blocks rollout.
   Verify candidate image IDs. The migration head is
   unchanged. No migration or schema changes are needed.
6. Under the lock and within the approved window, stop only live Caddy and
   API gracefully. Update the protected env and current symlink together,
   consistent with the candidate release marker. Use
   `candidate up -d --wait --no-deps --no-build api caddy`. Compare the DB
   container ID and volume with preflight. If either differs, stop and
   investigate before acceptance. Verify only Caddy is published on loopback,
   API and PostgreSQL remain healthy, and registration remains disabled.

### Post-deployment checks through the private tunnel

Use the exported **public** Caddy CA certificate and the established SSH
tunnel. These commands display raw fields and avoid credentials or cookies.

```sh
base=https://localhost:18443
for protocol in --http1.1 --http2; do
  curl "$protocol" --cacert ./caddy-ca.crt -sS -D - -o /dev/null "$base/"
  curl "$protocol" --cacert ./caddy-ca.crt -sS -D - "$base/api/health"
  curl "$protocol" --cacert ./caddy-ca.crt -sS -D - "$base/api/not-found"
  curl "$protocol" --cacert ./caddy-ca.crt -sS -D - -o /dev/null \
    -H 'Origin: https://foreign.invalid' "$base/api/health"
done
etag=$(curl --cacert ./caddy-ca.crt -sSI "$base/" |
  awk 'tolower($1) == "etag:" { sub(/\r$/, "", $2); print $2 }')
test -n "$etag"
curl --http2 --cacert ./caddy-ca.crt -sS -D - -o /dev/null \
  -H "If-None-Match: $etag" "$base/"
```

Require policy values and field counts from the matrix. Check the plaintext
redirect on the host loopback port 18080 or through a separately authorized
local forward. Complete login, workspace, save/reload, annotation and export
checks in the browser. Do not inject error fixtures or stop PostgreSQL to
exercise failure statuses in production.

### Rollback

If private HTTPS, headers or functional checks fail, keep the lock and stop
only the candidate API and Caddy. Restore the previous protected env and
current symlink from the recorded recovery point. Use the previous release's
Compose files and retained images with `up -d --wait --no-deps --no-build api
caddy`. Recheck health, loopback exposure, DB container identity and
registration. The previous release restores its previous header behavior.
Database restore is an independent recovery procedure for database incidents.
When the target rollback image contains the HSTS validator, run the same
preflight against the restored env and target image before activation.
The image entrypoint validates again during recreation. For older images
use their accepted preflight and expect their previous header policy.

### Public activation and remaining limits

CP4.3 must be separately authorized. Follow the
[public HTTPS procedure](stage-24-checkpoint-2-runbook.md#заголовки-http-та-майбутній-перехід-на-публічний-https-cp43)
for public binds, apex and www activation and removal of the private override.
Use `MYWAY_HSTS_MAX_AGE=300` initially and approve `31536000` separately.
A browser only clears cached HSTS for the same hostname after receiving
`max-age=0` through trusted HTTPS, or after expiry. Public certificates and
external reachability were outside local tests. The automatic plaintext
redirect can still identify Caddy. An already opened tab may request a
missing old chunk until HTML revalidation on reload. CSP, Permissions-Policy,
COOP, CORP, COEP, HSTS preload, subdomain HSTS and aggressive static caching
are deferred.

**Deferred follow-up — Frontend Asset Versioning & Deployment Recovery.**
Review old asset retention and recovery for tabs open across release changes.
SPA routing, asset retention and automatic reload stay outside CP4.1.6.

## Production deployment and acceptance

### Preflight and recovery point

The operator acquired the deployment lock and verified production health,
PostgreSQL 17.12 health, 3.0 GiB of available RAM and 66 GiB of available disk
space. Registration and public application access were disabled. The private
HTTP and HTTPS loopback bindings were in place. No MyWay maintenance timers
were configured.

| Backup | Production directory | Archive size |
| --- | --- | ---: |
| Pre-upgrade | `/var/backups/myway/pre-upgrade-22a5426-20261201T163736Z/database-backup/myway-20261201T163743Z-745e229bf24541b79a678876c296f2f1` | 50,206 bytes |
| Post-upgrade, 2026-12-01 17:09:44 UTC | `/var/backups/myway/post-upgrade-22a5426-20261201T170934Z/database-backup/myway-20261201T170944Z-2a04a6277ce745b4b9cde974806e7a82` | 50,739 bytes |

Both backup directories had mode `0700` and the files had mode `0600`.
Independent SHA-256 verification passed for both archives. The pre-upgrade
drill used the pinned PostgreSQL image. Each isolated restore completed in
one transaction and was followed by removal of its temporary container. Both backups
remain on the production host. Off-host backup remains a CP5 deliverable.

### Candidate delivery and validation

The release archive SHA-256 was verified independently on the Mac and
Hetzner as `eea81910035403ea02b335e87a36c786330d88017e71b6f227e5eb6e5c571082`.
The candidate was extracted to `/opt/myway/releases/22a5426`. The Caddyfile,
entrypoint validator, preflight helper, Dockerfile and Compose configuration
passed infrastructure review. The entrypoint and Python preflight files had
mode `0644` and were invoked explicitly through their interpreters.

Protected copies of the previous and candidate env were root-owned with mode
`0600`. The only candidate changes were the release identifier and the
explicit HSTS age. The non-secret private settings confirmed at acceptance
were:

| Setting | Value |
| --- | --- |
| `PUBLIC_ORIGIN` | `https://localhost:18443` |
| `CADDY_TLS_DIRECTIVE` | `tls internal` |
| `CADDY_WWW_SITE` | `http://www.disabled.invalid` |
| `MYWAY_HTTP_BIND` | `127.0.0.1:18080` |
| `MYWAY_HTTPS_BIND` | `127.0.0.1:18443` |
| `MYWAY_HSTS_MAX_AGE` | `0` |
| `REGISTRATION_ENABLED` | `false` |

Candidate Compose validation passed. Both images built for `linux/amd64`.

| Image | ID |
| --- | --- |
| Backend | `sha256:b46794a5523de64d769612f7f8edde21a7e5925faeb17f64361e789e52a58a67` |
| Edge | `sha256:b85fa5e6c8e248bedab61fb603656272c75ef155137d5a95d2a6905f5769ff77` |

The isolated Caddy preflight exited with code 0 and returned
`Valid configuration`. The live production env and PostgreSQL identity
remained unchanged during candidate preparation.

### Rollout and database continuity

The rollout replaced release `4c1ae7b6ac498e7fd71ed97bb76197350909e166` with
`22a54260eba7b4a570be84b55bd1be7de52fa7a6`. Only API and Caddy were stopped
and recreated. Both previous containers exited with code 0. The operator
updated the protected production env and the current release symlink under
the deployment lock, then started both services with `--no-deps` and
`--no-build`. The API became healthy and Caddy started successfully.
Production rollback was unnecessary.

PostgreSQL remained running throughout. All four before/after comparisons
matched:

| Comparison | Preserved evidence |
| --- | --- |
| Container identity | `b3b02bd38053620baf9e3f6f83e728f79b6bb24d7dd4e86381a40081510d8b51`, created `2026-11-30T15:09:44.407924544Z`, started `2026-11-30T15:09:44.63939483Z` |
| Persistent volume | `myway-prod_postgres_data` |
| Release-specific bind mounts | Unchanged. Retain `/opt/myway/releases/4c1ae7b` while the running PostgreSQL container uses its bind mounts. |
| HBA SHA-256 | `0132608758601bd56e080f9e5f4450a93bdb90d8001d73d0c1c04d9e8a0a104e` |

The rollout performed no database migration, schema change, ACL change or
HBA change. PostgreSQL did not restart or recreate. The final identity
comparison after acceptance and the restore drill also matched.

### Production HTTP and network acceptance

Before the rollout, production API responses contained two separate
instances each of `Cache-Control: no-store`, `Referrer-Policy: no-referrer`,
`Strict-Transport-Security: max-age=31536000` and
`X-Content-Type-Options: nosniff`. After the rollout, raw HTTPS responses had
exactly one applicable `Cache-Control` and one each of
`Referrer-Policy: no-referrer`, `Strict-Transport-Security: max-age=0`,
`X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`. `Server` was
absent, `Via` was preserved on proxied responses, and no unexpected
`Access-Control-Allow-Origin` was present.

All 10 raw header cardinality cases passed, with each route checked over
both HTTP/1.1 and HTTP/2.

| Route | Status | Cache-Control |
| --- | ---: | --- |
| `/` | 200 | `no-cache` |
| `/login` | 200 | `no-cache` |
| `/api/health` | 200 | `no-store` |
| Unknown API route | 404 | `no-store` |
| Unauthenticated `/api/graph` | 401 | `no-store` |

An HTTP/2 conditional HTML request returned `304` with the original ETag
and `no-cache`. Health returned `200` to a foreign Origin without CORS
permission. Plaintext HTTP returned `308`, preserved the path and query,
and carried no HSTS. The automatic redirect retained the documented
`Server: Caddy` exception. Failure cases `500`, `502` and `503` were
exercised only in isolated local environments.

Docker port mappings and host listeners confirmed private HTTP on
`127.0.0.1:18080` and private HTTPS on `127.0.0.1:18443`. Public HTTP and
HTTPS, PostgreSQL and FastAPI ports were unpublished. Registration remained
disabled. Independent external firewall connectivity retesting remains
pending.

### Manual functional acceptance and observation

The operator accepted **10/10** scenarios with nine PASS results and one
PASS with observation.

1. Login.
2. Graph and workspace loading.
3. Node and edge rendering.
4. Node movement, Save and Reload.
5. Annotation editing.
6. Layout switching.
7. SPA navigation and direct URL reload.
8. JSON Export.
9. Restore / Replace.
10. Logout and repeated Login.

During one login through a direct URL, the operator saw an unexpected graph
viewport scale or position. **Arrange → Fit to workspace** restored the
expected viewport. The operator could not reproduce the issue in subsequent
attempts. All remaining functional cases behaved as expected. This is a
non-blocking deferred UI reliability observation with unknown cause. A
CP4.1.6 regression has not been established. Investigate separately if the
issue becomes reproducible. Automatic fitting, viewport resets and frontend
changes are outside this closure. **Frontend Asset Versioning & Deployment
Recovery** remains a separate deferred item.

### Closure

Final health after the post-upgrade restore drill was
`{"status":"ok","environment":"production","database":"ok"}`. CP4.1.6 is
complete and production accepted. CP4.1 Security Preflight is complete
across its six checkpoints. CP4.2 DNS Configuration is next. Public HTTPS
activation and external connectivity acceptance remain separate upcoming
checkpoints. The limitations and deferred policies above still apply.

## Implementation commit and scope

`Normalize production HTTP security headers and cache policies`

Exact scope of the implementation commit:

- `.env.production.example`
- `app/core/auth_middleware.py`
- `app/core/response_headers.py`
- `app/main.py`
- `app/routers/auth.py`
- `deploy/Caddyfile`
- `deploy/Dockerfile.frontend`
- `deploy/caddy-entrypoint.sh`
- `deploy/caddy-preflight.py`
- `deploy/smoke/check.py`
- `deploy/smoke/compose.yml`
- `deploy/smoke/direct_headers.py`
- `deploy/smoke/header_fixture.py`
- `deploy/smoke/hsts.sh`
- `deploy/smoke/run.sh`
- `docker-compose.prod.yml`
- `docs/stage-24-checkpoint-2-runbook.md`
- `docs/stage-24-cp4-1-6-http-security-headers.md`
- `tests/test_response_headers.py`
