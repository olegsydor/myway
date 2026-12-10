# MyWay — CP5.1 — Baseline Review & Gap Analysis

**Stage 24 · Technical acceptance approved on 2026-12-10**

**Scope:** Local static review, bounded production observations, accepted operator-assisted inventory and Hetzner Console evidence.

**Authority:** [CP5 architecture](stage-24-cp5-backup-disaster-recovery-spec.md) and [CP5.1 scope](stage-24-cp5-1-baseline-review-spec.md).

## 1. Decision and evidence history

Oleh accepted the static review, the five operator-assisted verification blocks and the Hetzner Console verification. CP5.1 is technically accepted within the baseline-review scope. G01–G12 remain in the implementation backlog. CP5-F01 remains open. CP5.2 requires separate approval.

| Evidence stage | Disposition at that stage |
|---|---|
| Static repository review and reuse plan | Overall INCONCLUSIVE. Effective production inventory was unavailable and the standalone original Stage 24 plan was unavailable. |
| Direct read-only production supplement | Overall INCONCLUSIVE. SSH confirmed the release pointer and host baseline. Existing SSH access could not read the full release marker, inspect Docker, open the authorized PostgreSQL session, inspect protected configuration, establish registration state or access the provider console. |
| Operator-assisted inventory | Blocks 1–5 accepted. The initial Block 1 output stopped at a bind mount without a volume name. A corrected continuation captured DB provenance. Block 2 needed a separate locale query. Block 4 completed after a corrected scan handled no matches. The intermediate overall status remained INCONCLUSIVE pending provider evidence. |
| Hetzner Console and closure | Console evidence accepted. The original Stage 24 plan remains an unavailable historical input. Oleh approved the accepted CP4 closure and approved CP5 specifications as authoritative for this review. |

Evidence classifications in this report distinguish **observed local**, **observed live** through the bounded SSH session, **operator-observed** through supplied command output or console screenshots, **documented historical**, **provider-documented**, **inferred** and **unknown**. Technical acceptance covers this inventory and its stated limits. CP5 implementation, actual recoverability and compliance with the **6-hour RPO** and **4-hour RTO** remain unverified.

## 2. Static repository and deployment review

The review found local `master` and cached `origin/master` at `c263afccaed788185dcc400373afebde378354e1`. The accepted deployed commit `5180368da6cb815d9cc5ca8dda1db9054c25b2af` exists locally. Its tree differs from the documentation baseline only in documentation. Current remote state was outside scope. The review found no tracked modifications and preserved the four historical untracked items named in the parent spec and the two supplied untracked CP5 specs. The private audit bundles were left untouched. This closure adds this report and updates the parent spec.

The production stack consists of Caddy serving React and proxying FastAPI, a PostgreSQL database reachable over the internal Compose network, and a one-shot migrator. The deploy runbook transfers and checksums an exact Git archive, records the release marker and image IDs, uses versioned directories and the current symlink, and coordinates rollout with `/run/lock/myway-release.lock`. For populated databases it stops writers, gates migration on a local dump and isolated restore, runs Alembic as the migration owner, checks the revision and performs health checks. Compatible rollback reuses the prior images and config. An incompatible rollback needs an approved decision on newer writes and a verified restore into a separate volume. The accepted CP4 application rollout did not run a migration. Independent release availability and remote-verified pre/post-migration protection remain implementation work. [Production runbook](stage-24-checkpoint-2-runbook.md#порядок-deployment-після-погодження) · [CP4 rollout](stage-24-cp4-5-5-0-account-provisioning.md#production-acceptance-and-closure)

The backend, edge and DB target `linux/amd64`. The Dockerfiles pin base images, the frontend uses `npm ci` and Python uses tested constraints. These inputs support reproducibility. Cold recovery still needs independently retained runnable images or demonstrably reproducible build inputs. The migration chain includes normalized email collision checks, sequence changes, initial layout preconditions, graph and entitlement transformations and a production-only ACL migration requiring app settings, an online connection, expected ownership and the migration identity. The auth downgrade is disabled and the shape downgrade protects against lossy conversions. Test Historical Recovery with the matching old release, Forward Recovery to the explicitly selected release/revision, and Pre-deployment Recovery in a clean target with an explicit decision about writes after the snapshot. [Backend Dockerfile](../Dockerfile.prod) · [Edge Dockerfile](../deploy/Dockerfile.frontend) · [Alembic migrations](../alembic/versions)

## 3. Effective production inventory

### Host and release provenance

The bounded SSH observation at approximately 15:31 UTC and the operator outputs at 15:38–15:59 UTC were collected on 2026-12-10. The host baseline was accepted. It showed Ubuntu 24.04.5 LTS, two available CPUs, 3,905,904 KiB RAM total and 3,142,024 KiB available, 2 GiB active swap, and about 75 GiB root capacity with 65.5 GiB available. Block use was 9% and inode use 3%. Docker CLI 29.10.1 and Compose v5.8.0 were observed. The daemon version was outside that observation. Capacity checks must adapt to the actual host, workload, archive growth and staging needs. The documented Docker daemon, SSH hardening and sysctl files exist, and the release lock path exists. Its presence alone cannot establish correct lock use.

The operator confirmed the symlink target `/opt/myway/releases/5180368` and full `RELEASE_SHA` `5180368da6cb815d9cc5ca8dda1db9054c25b2af`. The pointer agreed at the start and end of the DB continuation. All observed images used `linux/amd64`.

| Component | Running container and image identity | Effective source and persistent state |
|---|---|---|
| API | `myway-prod-api-1`, ID `95e6852b35fc8603c3ec1a10fce9314899abfa316bf8e800874076568dfcbc16`. Image ID `sha256:6437ce4e12a4712de969637d3283d8c4eb5ff9b0e7910d925b4e5a4a3ca15c24`, tagged by the full release. | Compose labels point to `/opt/myway/current/docker-compose.prod.yml`. No API volume was reported. At 15:59:27 UTC this same instance reported `production_mode=true` and `registration_enabled=false`. |
| Caddy / frontend | `myway-prod-caddy-1`, ID `78edbe2bbcf7acb35b1cb8c32e99403d989a1f8c442eb71a1867f522b5c7919b`. Image ID `sha256:b85fa5e6c8e248bedab61fb603656272c75ef155137d5a95d2a6905f5769ff77`, tagged by the full release. | Same base Compose labels. `myway-prod_caddy_data` at `/data` and `myway-prod_caddy_config` at `/config`, both writable. |
| PostgreSQL | `myway-prod-db-1`, ID `b3b02bd38053620baf9e3f6f83e728f79b6bb24d7dd4e86381a40081510d8b51`. Observed image ID and repository digest match the pinned `postgres:17@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`. | Compose labels name `/opt/myway/releases/4c1ae7b/docker-compose.prod.yml` and `/etc/myway/compose.private.yml`. Five read-only bind sources remain under release `4c1ae7b`: `db-entrypoint.sh`, `install-db-hba.sh`, `pg_hba.conf`, `init-db.sh` and `init-db-hba.sh`. `myway-prod_postgres_data` is writable at `/var/lib/postgresql/data`. |
| Migrator | Production Compose defines a one-shot migration profile with the backend image. | Runtime inventory covered long-running services. Retain the deployment and Alembic inputs and the separately controlled migration identity. |

This mixed component provenance matches CP4 mount continuity. Backup manifests must identify effective component configuration and bind sources as well as the application release and database revision. The three project volumes above use the local Docker driver. [Production Compose](../docker-compose.prod.yml) · [CP4 handoff baseline](stage-24-cp4-6-domain-https-closure.md#cp5-handoff-baseline)

### PostgreSQL catalog and security

The operator's read-only inventory confirmed `myway`, PostgreSQL **17.12** (Debian package `17.12-1.pgdg13+1`), database size **9,254,579 bytes** and Alembic **`a24b01e4b901`**. The locale provider is **libc** (`datlocprovider=c`), with **`LC_COLLATE=en_US.utf8`**, **`LC_CTYPE=en_US.utf8`**, empty `datlocale` and recorded **`datcollversion=2.41`**. The recovery target must provide the locale and compare its actual collation version with the recorded value before acceptance.

The only extension observed was `plpgsql` 1.0 in `pg_catalog`. Only the built-in `pg_default` and `pg_global` tablespaces were present. The database belongs to `myway_admin`; the application schema, 13 tables and nine sequences belong to `myway_migrate`. Migrator and runtime are login roles without superuser, replication, role/database creation or BYPASSRLS. The observed membership rows were built-in monitoring memberships. No membership involving `myway_runtime` or `myway_migrate` was reported. The runtime ACLs agree with the reviewed migration: explicit connect/schema usage, read-only Alembic and type catalogs, scoped DML, six runtime sequences with USAGE, and entitlement UPDATE confined to `revoked_at`. The reported database, schema and relation ACLs contained no PUBLIC grants. The column grant and empty default ACL inventory agree with the current contract. RLS is absent on the inspected relations. Composite ownership FKs protect referential integrity and application filtering provides tenant visibility under the shared runtime role.

The allowlisted configuration inventory showed UTF8, UTC, SCRAM, `fsync=on`, `full_page_writes=on`, `data_checksums=off`, `wal_level=replica`, no preload library or custom default/temp tablespace, and no database/role overrides. Active configuration paths point into PGDATA. The parsed HBA file returned two SCRAM and two reject rules with no parse errors. Parsed rules are catalog evidence; the last successful HBA reload was outside the review. This was a read-only catalog check. The historical CP4 functional 157/157, API 44/44, session invalidation 9/9 and tenant integrity 663/663 results remain prior acceptance evidence. [Role bootstrap](../deploy/init-db.sh) · [ACL migration](../alembic/versions/a24b01e4b901_runtime_acl.py) · [CP4 functional summary](stage-24-cp4-5-functional-acceptance.md) · [CP4 catalog contract](stage-24-cp4-5-7-4-database-tenant-integrity.md)

### Configuration and backup scope

| Component | Classification and recovery dependency |
|---|---|
| PostgreSQL logical state and globals | Backup required for schema/data, Alembic state and sequence state. Retain effective server settings from PGDATA and the exact reviewed bind sources. Reproduce roles and settings from reviewed bootstrap if catalog equivalence is demonstrated, or use a protected globals export. Routine physical PGDATA capture remains outside logical backup scope. |
| Protected production configuration | `/etc/myway/production.env` and `/etc/myway/compose.private.yml` are root-owned, mode 0600. Capture required configuration encrypted on schedule and after relevant changes. Preserve the private override as a recovery input. |
| Production env key inventory | Operator observed `AUTH_SECRET`, `CADDY_TLS_DIRECTIVE`, `CADDY_WWW_SITE`, `MYWAY_HSTS_MAX_AGE`, `MYWAY_HTTPS_BIND`, `MYWAY_HTTP_BIND`, `MYWAY_RELEASE`, `POSTGRES_ADMIN_PASSWORD`, `POSTGRES_MIGRATION_PASSWORD`, `POSTGRES_PASSWORD`, `PUBLIC_ORIGIN`, `REGISTRATION_ENABLED`, `SMTP_FROM`, `SMTP_HOST`, `SMTP_PASSWORD`, `SMTP_PORT` and `SMTP_USERNAME`. Effective container key inventories included Compose-provided production, SMTP, DB and image defaults. The values collected for this report are limited to the two approved production and registration booleans. |
| Release and host inputs | Retain exact source, deploy scripts, Dockerfiles, Compose/Caddy inputs, migrations, dependency locks, image digests and independently runnable build inputs. Reproduce approved Docker log settings, SSH hardening, OS and sysctl prerequisites, time sync, swap and network/firewall rules. Record host-specific overrides and provider prerequisites in the Recovery Kit. |
| Caddy `/data` | 17 regular files. ACME, certificates and PKI categories were present. Keep in protected backup scope until reissuance and required trust recovery are demonstrated. |
| Caddy `/config` | One regular file, `caddy/autosave.json`. Its equivalence to the declared Caddyfile and environment remains unknown. Keep in backup scope pending a reproducibility check. No sensitive Caddy state was inspected. |
| Local recovery directory | `/var/backups/myway` is root-owned, mode 0700. Operator observed 66 regular files totaling 391,604 bytes, including seven `database.dump` files. The newest dump by mtime, `1796405922` Unix seconds, was 53,239 bytes. File metadata does not determine snapshot time, success, restore readiness or independence. |
| Provider-managed dependencies | Hetzner server backups/firewall and console, Porkbun DNS, Brevo sender/domain/relay, and ACME. Keep independent account and MFA recovery. TLS renewal remains a CP6 item and SMTP IP allowlist verification a CP7 item. |
| Independent operational state | Off-host artifacts, release dependency retention, encrypted key copies, trusted manifests, independently accessible status and security reconciliation evidence remain implementation requirements. |

Scope excludes development and smoke fixtures as production state. Their isolated Compose configurations remain useful for recovery tests.

## 4. Hetzner Console Verification

**Operator-observed on 2026-12-10.** Accepted screenshots supplied by Oleh showed `myway-01` (CPX22), operational Cloud Backups, seven consecutive daily backups marked Available, and no attached Hetzner Cloud Volumes.

| Backup timestamp (UTC) | Image size | Status |
|---|---:|---|
| 2026-12-10T10:58:15Z | 2.60 GB | Available |
| 2026-12-09T10:58:20Z | 2.41 GB | Available |
| 2026-12-08T10:58:18Z | 2.26 GB | Available |
| 2026-12-07T10:59:22Z | 2.15 GB | Available |
| 2026-12-06T10:58:09Z | 2.56 GB | Available |
| 2026-12-05T10:58:12Z | 2.51 GB | Available |
| 2026-12-04T10:58:12Z | 2.46 GB | Available |

**Provider-documented.** Hetzner automatically takes daily copies of the server disk in a provider-selected time window. The seven slots rotate automatically, with the oldest removed when a new backup fills the rotation. Attached Cloud Volumes are excluded. Rebuilding in place overwrites the server disk. A backup can also create a new server of the same architecture. The backup remains within Hetzner and is bound to its source server, with automatic deletion if that server is deleted. Recovery depends on provider and account access. Hetzner recommends powering off for consistency and does not guarantee disk consistency for copies of a running system. The observed timestamps establish a pattern for that week; no fixed UTC time is assumed. [Hetzner overview](https://docs.hetzner.com/cloud/servers/backups-snapshots/overview/) · [Hetzner FAQ](https://docs.hetzner.com/cloud/servers/backups-snapshots/faq/)

The current unattached-volume inventory removes that specific exclusion for the observed topology. Actual image contents, database consistency and recoverability remain unverified. No Hetzner image was restored. Use these backups as a complementary provider recovery option and measure independent logical recovery separately.

## 5. CP5-F01 — Account Maintenance Scheduling Verification

**Status: OPEN.** On 2026-12-10 at 15:55:45 UTC the operator confirmed `LoadState=not-found` for the named MyWay maintenance and backup service/timer pairs. The registered system timer inventory identified no MyWay job. The completed 15:57:46 UTC scan found no direct MyWay signatures in the inspected system scheduler files and running-container entrypoint/command metadata. External scheduling, user-level scheduling and indirect wrappers were not conclusively excluded. Existence of local dumps does not establish a schedule, and the distro package database timer is unrelated.

The intended maintenance unit runs auth cleanup and due-account purge daily at 03:30 UTC under the release lock. If equivalent scheduling is absent, cleanup and due deletions may be delayed. The proposed remediation owner is **CP5.5**, subject to implementation approval. Identify any equivalent schedule before deciding remediation, then verify that both jobs run and demonstrate success and failure evidence before public launch. [Maintenance unit](../deploy/systemd/myway-maintenance.service) · [Maintenance timer](../deploy/systemd/myway-maintenance.timer) · [Maintenance script](../deploy/maintenance.sh)

## 6. Updated gap register

All gaps remain **OPEN** for implementation. The evidence column records what the baseline work resolved.

| ID | Severity | Latest evidence and disposition | Remediation, owner and approval dependency |
|---|---|---|---|
| G01 | HIGH | Operator confirmed full marker, image identities, mounts and mixed release provenance. | Capture and verify component-level release/configuration in every manifest. CP5.4. Approve metadata contract and collection scope. |
| G02 | BLOCKER | Catalog and locale baseline accepted. Stage 20 strips owner/ACL/tablespace on test restore. | Approve separate backup reader and bootstrap vs protected globals handling. Restore roles before objects and verify equivalent privileges and locale. CP5.4/5.6. |
| G03 | BLOCKER | Protected config and effective key names captured. Caddy ACME/PKI and autosave presence confirmed, reproducibility unresolved. | Approve encrypted scope, config change capture and TLS/Caddy recovery classification. Depends on G01/G06. CP5.4. |
| G04 | BLOCKER | Runtime identity and build inputs known. Independently available runnable historical release remains unverified. | Approve immutable release bundle and retention across dependent recovery points. Prove cold start. Depends on G05/G06. CP5.4/5.6. |
| G05 | BLOCKER | Hetzner provider backups available. Independent B2 workflow remains unverified. | Approve isolated B2 capability, billing, credential, exact-version, lock and expiry checks. CP5.2. |
| G06 | BLOCKER | Existing tool produces local plaintext archives. Encryption, key copies, trusted origin and remote recovery unverified. | Approve age key custody, split access, protected staging, release/key retention and provenance. Depends on G05. CP5.3/5.4. |
| G07 | HIGH | Live headroom observed. Named schedule absent. CP5-F01 remains open. | Approve host orchestrator, persistent 4-hour UTC schedule, bounded retries, shared lock and verified pre/post-migration gates. Resolve maintenance scheduling. Depends on G01–G06. CP5.5. |
| G08 | HIGH | Local files and command/journal mechanisms observed. Independent freshness and restore history unverified. | Approve atomic status publication, independent evidence, redacted history and CP6 interface. Depends on G05/G07. CP5.5/5.9 and CP6. |
| G09 | BLOCKER | Historical local restores support content-level diagnostics. No CP5 off-site or security-preserving restore run. | Approve protected restore environment and production archive use. Verify Historical, Forward and Pre-deployment Recovery with target revisions and security checks. Depends on G02–G06. CP5.6. |
| G10 | BLOCKER | Reviewed lifecycle state is DB-backed. Independently durable complete post-snapshot evidence remains unknown. | Approve stable identity, ordering/durability, privacy, retention and fail-closed rules. Design before CP5.4. Implementation approval remains in CP5.7. |
| G11 | HIGH | Hetzner Console baseline accepted. Clean-host restore, recovery duration and provider-image recovery untested. | Approve isolated clean-host drill and separate provider recovery exercise as needed. Measure objectives. Depends on G02–G10. CP5.8/5.9. |
| G12 | HIGH | Existing rollout and rollback documentation reviewed. CP5 runbook and actual cutover unverified. | Approve exercised runbook, cleanup evidence, CP6 handoff and eventual cutover separately. Depends on G07–G11. CP5.9, CP6 and CP7. |

## 7. Stage 20 reuse and approved refinements

**Reuse** the custom-format dump, SHA-256 streaming, restrictive files/directories, checksum verification, full archive read, redacted failures, test isolation and synthetic fingerprints. Historical Stage 20 evidence used PostgreSQL 17.10. A CP4 production-source archive was also restored locally on the VPS in isolation. Both remain historical evidence. The helper checks PG major compatibility, uses a short dump lock wait and cleans ordinary failed staging. It needs total deadlines, interruption/restart cleanup and exact PG 17.12 acceptance testing. The content diagnostic intentionally restores without ownership, privileges or tablespaces. Preserve that path. A full archive read provides more coverage than an archive listing. Actual restore and post-restore checks establish recoverability. [Stage 20 results](stage-20-checkpoint-5.md) · [Backup helper](../scripts/backup_restore.py) · [Fixture drill](../scripts/backup_restore_drill.py)

**Adapt** production invocation to record the effective stack and use an approved backup reader without expanding runtime privileges. Build a separate security-preserving restore path. Reconstruct or restore required globals first and verify owner, direct/effective ACLs, PUBLIC/default grants, sequence state, revision, targeted tenant invariants and runtime behavior. Reuse the release lock with explicit outer ownership to avoid nested acquisition, and coordinate backup, configuration changes and deployment. Gate state-changing deployment on a verified pre-deployment backup and verified target release artifacts. Require verified post-migration backup and a reviewed failure policy that accounts for newer writes. Keep cleanup, peak disk/memory limits and bounded retry staging configurable.

**Add** versioned encrypted bundles, independent immutable releases, trusted exact object versions, retention and verification evidence, Recovery Kit and independent status. Use the 7/30/90-day tiers and 30-day pre-deployment tier with dependency-aware release/key retention. Verify exact-version content using a validated checksum or readback, plus retention and release availability. Separate production upload/verify, recovery and policy administration access. Validate both independently protected age recovery copies and keep private decryption keys off production. Preserve all parent requirements.

**Design Security Reconciliation before CP5.4 implementation** while keeping checkpoint numbering and requiring separate approval for CP5.7 implementation. Historical restore can reintroduce purged accounts, expired or revoked sessions and action tokens, older passwords, lost cancellations, blocks and grants. Reviewed mutations are DB-backed, user IDs are sequence-generated and operator output does not establish a complete independent event stream. Evaluate non-reused identity, transaction/event ordering, an independently durable recovery watermark, privacy, retention and an explicit response to missing events. Keep the service private and purge jobs disabled until reconciliation or an approved fail-closed procedure establishes eligibility. Session and token invalidation is one gate. Test account deletion and cancellation, wrong-user protection, old credentials, bans and entitlement changes separately. [Auth routes](../app/routers/auth.py) · [Account purge](../app/commands/account_deletion.py) · [Operator auth commands](../app/commands/auth.py)

## 8. Observability, recovery acceptance and limits

CP5 must expose running stage, measured progress where available, retry/failure/cleanup outcomes, sizes, historical attempts and restore duration and result through a documented CLI/status contract. Publish last verified snapshot separately from the latest attempt, with exact object version, retention and release/schema identity. Publish redacted freshness evidence independently of production. Age is measured from the consistent snapshot. Warn at **4.5 hours**, go critical beyond **6 hours**, and surface unknown evidence explicitly. CP6 consumes these signals for independent external alerts and a private dashboard, including retention, overdue restores and RTO trend. Stack selection remains deferred.

Use protected local periodic restores and the clean VPS drill with no public access, live SMTP, production jobs or production write credentials. An isolated new Hetzner VPS exercise can test independence from the production host and provider snapshots. Cross-provider recovery and end-to-end detection, DNS/TLS/SMTP cutover remain separate demonstrations. Measure selected snapshot-to-incident age and technical elapsed time from exercise initiation, including provisioning and validation. Carry TLS renewal into CP6 and SMTP IP allowlist into CP7. Public registration remains disabled.

Parent implementation traceability remains intact. **A01–A04** scope/globals/configuration/releases belong to CP5.4/5.6. **B01–B04** provider storage/protection/expiry to CP5.2. **C01–C04** encryption/key custody and rotation to CP5.3/5.4/5.6. **D01–D06** orchestration/deploy/verification to CP5.5. **E01–E06** database, application and schema/security recovery to CP5.6. **F01–F04** reconciliation and isolation to CP5.7/5.8. **G01–G06** clean-host recovery and objectives to CP5.8. **H01–H05** runbook/evidence/cleanup and CP6 handoff to CP5.9. **O01–O06** operational evidence to CP5.5/5.6/5.9 and the CP6 interface. Execution acceptance under those categories remains pending.

## 9. Final BR-01–BR-12 traceability

| ID | Accepted review evidence and remaining boundary |
|---|---|
| BR-01 | Local and cached refs separated from historical deployed commit and operator-confirmed effective runtime provenance. Remote Git state outside scope. |
| BR-02 | Stage 20 backup, validation and disposable restore traced. Historical 17.10 and current 17.12 baselines distinguished. Reuse and separate recovery paths accepted. |
| BR-03 | Release, migration, compatible rollback, lock and pre/post gates mapped. Effective mount history confirmed. Coordinated remote backup gates remain implementation. |
| BR-04 | Role, ownership, memberships, ACLs, globals, locale and settings baselined. Security-preserving restore and effective privilege regression remain future work. |
| BR-05 | Effective mount and config sources, sensitive key names, host prerequisites, Caddy state and Hetzner coverage classified. Caddy reproducibility remains unverified. |
| BR-06 | Independent executable releases, matching snapshots, build dependencies and migration recovery paths mapped. Cold standalone recovery remains unverified. |
| BR-07 | Storage, exact verification, encryption, key custody and retention checks scoped. B2 actions and capability tests remain pending. |
| BR-08 | Host capacity, visible scheduling, lock and evidence gaps inventoried. CP5-F01 open with explicit verified scope. CP6 dependencies mapped. |
| BR-09 | Reconciliation and fail-closed design risks documented. Approved design sequencing before CP5.4. Implementation and completeness of independent evidence remain unresolved. |
| BR-10 | Isolation, clean-host dependencies, provider coverage/limitations, RPO/RTO and runbook gates mapped. Hetzner and clean-host restore tests remain unexecuted. |
| BR-11 | Parent A–H/O inventory linked to proposed checkpoint execution and evidence. No implementation result inferred from review acceptance. |
| BR-12 | Read-only baseline checks stayed within scope, with sanitized evidence and history preserved. Final closure work is documentation only. |

## 10. Handoff

**CP5.1 technical acceptance: approved.** The accepted evidence closes the baseline-review checkpoint with the limits recorded above. Preserve the earlier INCONCLUSIVE outcomes as historical findings. Leave CP5-F01 open and verify account maintenance operationally before public launch.

Recommended CP5.2 scope, after separate approval, is to validate the Backblaze B2 EU candidate through a bounded isolated exercise. Confirm region, account/billing and MFA recovery, least-privilege roles and denied producer deletion/bypass, exact-version retrieval and content verification, default Governance Object Lock and actual version lifecycle expiration. Define short-lived disposable test cases before committing any production policy. Design Security Reconciliation ahead of CP5.4 where it affects snapshot and bundle contracts.

The review did not perform a production backup, restore, deployment, migration, service restart, provider mutation, behavioral regression or registration test. No production setting, schema, credential or infrastructure was changed. CP5.2 has not started.
