# Stage 24 — CP4.3 · Public HTTPS

Public HTTPS was activated on **2026-12-01** and technical acceptance was
completed on **2026-12-02**. This report records the operator's results for
the approved restricted public prelaunch. Registration remains disabled.

| Baseline | Value |
| --- | --- |
| Git HEAD | `28573737b8e12c0bc502d7c6529a4aacb0987e40` |
| Active production release | `22a54260eba7b4a570be84b55bd1be7de52fa7a6` |
| Expected Alembic head, unchanged by this checkpoint | `a24b01e4b901` |
| PostgreSQL | 17.12 |

[CP4.1 Security Preflight](stage-24-cp4-1-6-http-security-headers.md) and
[CP4.2 DNS Configuration](stage-24-cp4-2-dns-configuration.md) were completed
before activation.

## Preflight and verified recovery point

Production health passed and TCP ports 80 and 443 were available before
activation. The Hetzner firewall rules were reviewed and fully applied, and
the operator confirmed the firewall resource association. SSH access remained
restricted. The deployment lock was acquired and the existing production runbook
was reviewed.

- Recovery directory: `/var/backups/myway/pre-public-https-20261201T183723Z`.
- Database archive directory relative to the recovery directory:
  `database-backup/myway-20261201T183743Z-d6b9b504945840bda07dbe1ac05e9524`.
- PostgreSQL archive size: 50,747 bytes. Directory mode: `0700`. Archive mode: `0600`.
- Independent SHA-256 verification and isolated single-transaction restore both
  passed. The disposable PostgreSQL instance was removed.
- The previous production env and private Compose override were preserved with
  mode `0600`. PostgreSQL container, volume, mount and HBA baseline snapshots
  were saved.

## Public configuration and activation

| Setting | Effective value | Checkpoint change |
| --- | --- | --- |
| `PUBLIC_ORIGIN` | `https://mywaygraph.com` | Changed |
| `CADDY_WWW_SITE` | `www.mywaygraph.com` | Changed |
| `CADDY_TLS_DIRECTIVE` | Empty | Changed |
| `MYWAY_HTTP_BIND` | `0.0.0.0:80` | Changed |
| `MYWAY_HTTPS_BIND` | `0.0.0.0:443` | Changed |
| `MYWAY_HSTS_MAX_AGE` | `300` | Changed |
| `REGISTRATION_ENABLED` | `false` | Preserved |
| `MYWAY_RELEASE` | Existing production release | Preserved |

These were the only six environment changes. Candidate Compose validation and
isolated Caddy configuration preflight passed. The public profile excluded the
private Compose override, which remains available for rollback.

API and Caddy were recreated with the existing production images. PostgreSQL
continued running in the existing container. The checkpoint required no new
application release, image build or database migration. Public HTTPS became
operational on 2026-12-01 and public health returned:

```json
{"status":"ok","environment":"production","database":"ok"}
```

## TLS and redirects

Both domains resolved to and connected to `116.203.245.189`. Each served its
own certificate, and both passed curl TLS verification without insecure flags.

| Subject CN | SAN | Issuer | Not before (UTC) | Not after (UTC) |
| --- | --- | --- | --- | --- |
| `mywaygraph.com` | `DNS:mywaygraph.com` | Let's Encrypt YE2 | 2026-12-01 17:47:00 | 2027-03-01 17:46:59 |
| `www.mywaygraph.com` | `DNS:www.mywaygraph.com` | Let's Encrypt YE2 | 2026-12-01 17:46:59 | 2027-03-01 17:46:58 |

Caddy manages automatic renewal. A public certificate renewal has yet to be
observed in production. Certificate monitoring remains deferred to CP6.

| Root URL | Observed result |
| --- | --- |
| HTTP apex | 308 to HTTPS apex |
| HTTPS apex | 200 |
| HTTP www | 308 to HTTPS www |
| HTTPS www | 301 to HTTPS apex |

Root URL acceptance was **4/4 PASS**. Path and query preservation was
**3/3 PASS** for `/login?cp43=redirect-test`. HTTP apex took one redirect,
HTTP www took two and HTTPS www took one. All three ended at
`https://mywaygraph.com/login?cp43=redirect-test` with HTTP 200.

## Public HTTP security

HTTPS HTML returned `Strict-Transport-Security: max-age=300`,
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer` and `Cache-Control: no-cache`. ETag and
Last-Modified were present. No Server header or duplicate security headers
were observed. The plaintext HTTP redirect carried no HSTS and retained
`Server: Caddy` as previously accepted for automatic redirects.

| Public HTTP/2 API route | Status |
| --- | ---: |
| `/api/health` | 200 |
| Unauthenticated `/api/graph` | 401 |
| `/api/nonexistent-cp43-test` | 404 |

All three returned `application/json`, `Cache-Control: no-store` and one
instance of each expected security header. Server was absent and Via was
preserved. API header acceptance was **30/30 PASS** on the agreed checklist.

## Final server-side acceptance

On 2026-12-02, production Compose configuration was valid. API and Caddy had
been running for approximately 27 hours. API and PostgreSQL were healthy,
and the production release remained unchanged. Available RAM was 3.0 GiB,
swap usage was 256 KiB, available disk space was 66 GiB and disk utilization
was 9%. The running API had the expected public origin and
`REGISTRATION_ENABLED=false`. The running Caddy had the expected origin,
www site and HSTS age. Deployment lock availability was confirmed.

All four PostgreSQL baseline comparisons passed. Container ID and creation
and start timestamps matched, as did volume identity, mounts and HBA
checksum. This evidence covers infrastructure and HBA continuity. Database
content equality was outside these comparisons.

Host listeners and Docker mappings showed public IPv4 TCP bindings on
ports 80 and 443. SSH listened on IPv4 and IPv6 under the existing cloud
firewall restrictions. PostgreSQL and FastAPI ports were unpublished.
Private ports 18080 and 18443 were no longer listening. UDP 443 was
unpublished and there was no public application IPv6 binding. External
port isolation acceptance remains part of CP4.4.

## Deferred work and diagnostic notes

Technical acceptance covers the restricted prelaunch. Full production
readiness and open registration have separate acceptance requirements.

- **CP4.4** — Full external IPv4 and IPv6 connectivity and isolation verification.
- **CP4.5** — Public authentication and functional acceptance.
- **CP5** — Provider backup recovery and off-host disaster recovery.
- **CP6/CP7** — Monitoring, maintenance and restart readiness, with public
  certificate renewal monitoring in CP6.
- Confirm the SMTP IP allowlist and remove temporary internal Caddy CA trust
  from the workstation.
- Obtain separate approval before increasing HSTS to `31536000` or enabling
  registration.
- The CP4.2 local DNS anomaly remains non-blocking with unknown root cause.

Two workstation command compatibility issues were resolved during acceptance.
LibreSSL 3.3.6 lacked `openssl x509 -ext`, so certificate inspection used
the text output. A zsh loop used the special variable `path`, temporarily
affecting PATH resolution. The corrected command used `endpoint` and
`/usr/bin/curl`. Both issues were confined to the workstation diagnostics.

**CP4.3 technical acceptance is complete.** The next checkpoint is
**CP4.4 External Connectivity**. Registration remains disabled and HSTS
remains `max-age=300`.
