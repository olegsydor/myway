# Stage 24 — Checkpoint 3: Production Deployment Closure

**Status:** Deployed privately and manually accepted on 2026-11-28.

**Application release:** `b2feb554f5bcdeff48ddc236a31717a9f89a8e51`.

This report records the operator's deployment and acceptance results. The [deployment runbook](stage-24-checkpoint-2-runbook.md#фактичне-приватне-розгортання-cp3) records the procedure and the CP4 transition.

## Infrastructure and release

| Item | Deployed value |
| --- | --- |
| Host | Hetzner CPX22, Nuremberg, `myway-01` |
| OS and timezone | Ubuntu 24.04.5 LTS, UTC |
| Container runtime | Docker Engine 29.10.1, Docker Compose v5.8.0 |
| Database | PostgreSQL 17.12 |
| Release directory | `/opt/myway/releases/b2feb55` |
| Active release | `/opt/myway/current` symlinks to the release directory |
| Release marker | `RELEASE_SHA` records the full accepted commit SHA |
| Production environment | `/etc/myway/production.env`, `root:root`, mode `0600` |
| Backup directory | `/var/backups/myway`, `root:root`, mode `0700` |

The accepted commit was packaged with `git archive` and delivered by SCP, with GitHub credentials kept off the VPS. The delivered archive's SHA-256 was `4e065120db1a62578865ce860f0c10261cc91c2bac084515112b6a723f96a847`.

| Image | Deployed image ID |
| --- | --- |
| Backend | `sha256:ac53690b9e4d9a8eaf9a82f447fb46cfef3581b7697721bb6c9f18d4c0f32da7` |
| Edge | `sha256:6164c03c224e2f07a06481609717fea0b7b6b62a51320737784a0c08c8104c8f` |

## Database acceptance

- Clean PostgreSQL initialization succeeded. Separation of `myway_admin`, `myway_migrate`, and `myway_runtime` was verified.
- Alembic reached `a24a01e4b901`. `alembic check` returned `No new upgrade operations detected.`
- `myway_migrate` owned 13 tables and 9 sequences. Runtime DML privileges were verified. Runtime schema `CREATE` and table `TRUNCATE` were prohibited. Runtime DML on `alembic_version` remains excessive and requires review.
- The dictionaries contained 8 node types and 11 edge types, including Person and Knows. User data tables were verified empty before application acceptance.

## Private HTTPS deployment

The temporary production origin was `https://localhost:18443`, with Caddy internal TLS and SSH local port forwarding. The first HTTPS connection failed because the origin made Caddy listen on container port `18443`, while Compose mapped host port `18443` to container port `443`.

The operator added `/etc/myway/compose.private.yml` with mode `0600` and passed it after the main production Compose file:

```yaml
services:
  caddy:
    ports: !override
      - "127.0.0.1:18080:80"
      - "127.0.0.1:18443:18443"
```

The port correction recreated only Caddy. The deployed image IDs, PostgreSQL instance, and accepted application release were retained. CP4 will remove the private override from the Compose invocation when switching to public TLS.

## Manual acceptance

- PostgreSQL and FastAPI were healthy, and Caddy was running. PostgreSQL and FastAPI published no host ports. Caddy's ports were bound to loopback only.
- HTTPS certificate validation passed locally and through the SSH tunnel. Browser access and React SPA delivery were confirmed.
- The health API reported `status: ok`, `environment: production`, and `database: ok`. An unknown API endpoint returned HTTP 404 with JSON.
- The first user registered during private acceptance. Real Brevo verification and password reset emails were received. Logout and subsequent login were confirmed.
- After acceptance, registration was disabled in both `production.env` and the running API container. The final health check passed.

## Idle resource baseline

| Measurement | Observed value |
| --- | ---: |
| Caddy memory | 12.83 MiB |
| FastAPI memory | 62.05 MiB |
| PostgreSQL memory | 31.5 MiB |
| Combined Docker Stats memory | 106.38 MiB |
| Host memory | 674 MiB used, 3.1 GiB available |
| Swap used | Zero |
| Disk used | 5.7 GiB, 8% |

These readings describe idle operation. Load and capacity remain unmeasured.

## Remaining infrastructure and security gates

- Verify the SSH host fingerprint independently.
- Verify external firewall rules and port exposure.
- Resolve duplicate HTTP security response headers.
- Reduce excessive runtime DML privileges on `alembic_version`.
- Review local PostgreSQL trust authentication and PostgreSQL data checksums.
- Set up off-host backups and perform a production restore drill.
- Activate the maintenance timer after approval.
- During CP4, remove the private Compose override from the invocation. After public TLS activation and validation, remove the temporary Caddy CA trust from the workstation.

DNS was unchanged. Public application access and public registration remain disabled.
