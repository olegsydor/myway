# MyWay — Stage 24, CP5: Backup & Disaster Recovery

**Date:** 2026-12-10  
**Status:** Architecture approved. CP5.1 baseline review technically accepted on 2026-12-10. Implementation and operational acceptance pending. [CP5.1 report](stage-24-cp5-1-baseline-review-report.md).

**Authority:** This specification records the decisions agreed with Oleh. Open implementation questions require evidence and approval; this document is not authorization to modify production.

## 1. Baseline and boundaries

MyWay is a multi-user personal graph application using React/React Flow, FastAPI, SQLAlchemy async/asyncpg, PostgreSQL, Alembic, Docker Compose and Caddy. Stage 24 CP1–CP4 are completed; CP4 was accepted on 2026-12-09 for restricted public prelaunch. CP6 Monitoring and CP7 Production Acceptance remain pending. Public registration remains disabled.

- Repository: `olegsydor/myway`; local path `/Users/olehsydor/Projects/myway`; branch `master`.
- Accepted documentation baseline: `c263afccaed788185dcc400373afebde378354e1` (Complete Stage 24 domain and HTTPS acceptance). Local/remote synchronization and working tree status are historical observations, to be rechecked separately.
- Accepted deployed application release: `5180368da6cb815d9cc5ca8dda1db9054c25b2af`. Do not confuse repository HEAD with deployed release.
- Production: Hetzner CPX22, Nuremberg, Ubuntu 24.04 LTS, 2 vCPU, 4 GB RAM, 80 GB storage; `https://mywaygraph.com`, Porkbun DNS; Brevo email.
- PostgreSQL 17.12, pinned image `postgres:17@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`; accepted Alembic head `a24b01e4b901`.
- Release symlink `/opt/myway/current`; protected environment `/etc/myway/production.env`.
- Preserve pre-existing untracked files: `docs/stage-23-create-search-workspace-flow-spec.md`, `docs/stage-24-checkpoint-1.md`, `docs/stage-24-checkpoint-2-spec.md`, `stage-23-input-HEAD.zip`.
- Prior acceptance: functional 157/157; API authorization 44/44; server-side session invalidation 9/9; Database Tenant Integrity 663/663 (364 expected rejections, 299 successes/controls, 11 checkpoints). Preserve the shared runtime role, composite ownership FKs, object/column grants and application tenant-visibility boundary; RLS is absent. Do not expand runtime privileges for backup.
- Stage 20 provides custom-format dumps, SHA-256, restrictive permissions and isolated restore tests (previously PostgreSQL 17.10), including corrupted archive rejection. Preserve the existing Stage 20 restore-test as a content-level diagnostic and add a separate security-preserving recovery path. User JSON export/import/Restore/Replace is not infrastructure DR.

## 2. Approved recovery objectives and architecture

RPO: **6 hours**. RTO: **4 hours**. Schedule logical backups every **4 hours**, UTC. These are internal objectives, not public SLAs. RPO is measured from the selected consistent snapshot to incident time; remote upload completion does not reset snapshot age. RTO includes detection, response, provisioning, recovery, validation and cutover in a real incident. CP5 measures technical recovery from exercise initiation; end-to-end confirmation depends on CP6/CP7. Record breaches rather than masking them. For corruption or compromise a trusted older point may be necessary.

Three complementary mechanisms:

1. Hetzner Cloud Backups daily for convenient infrastructure recovery; verify actual coverage and restore limitations. Do not assume crash-consistent images substitute for logical database backups.
2. Application-aware logical backups encrypted before upload to independent off-site object storage. Backblaze B2 EU Central (Amsterdam) is approved as the initial candidate, conditional on registration, billing, region, permissions and operational validation. Provider replacement requires approval but should not require redesign of bundle format. Use S3-compatible interface where practical; isolate provider-specific retention/checksum behavior.
3. Independent Recovery Kit containing runbook, access recovery information and decryption material, accessible without the production host or its provider.

No permanent standby, streaming replication, WAL archiving/PITR, automatic failover, multi-region deployment or Kubernetes at this stage. Reassess objectives as the product grows. Current Hetzner/Brevo plans are deployment choices, not architectural limits. Resource safeguards must adapt to available capacity, not hard-code 80 GB.

## 3. Backup scope and consistency

| Category | Frequency / requirement |
|---|---|
| Full PostgreSQL logical archive | Every four hours, custom format; all application schemas/data, sequences, constraints, indexes, functions, triggers, Alembic state, ownership and ACLs |
| Database global objects | Recover required roles, memberships, role attributes, privileges and any required tablespaces/settings using reviewed bootstrap or protected globals export; validate equivalence |
| Configuration and secrets | Every four hours and after relevant changes; encrypted; include required production environment, overrides, PostgreSQL configuration and unique persistent service data |
| Application release bundle | Each deployed release; independent, immutable reference linked from each backup |
| Recovery Kit | Update after relevant changes; independently accessible |
| Infrastructure backup | Daily provider facility |

Inventory every persistent volume and bind mount; include all non-reproducible data. Document firewall, OS prerequisites, DNS, Caddy, systemd and external dependencies. TLS certificates may be reissued if verified feasible; otherwise protect required state. Do not routinely archive OS files, physical PG data directory, build caches, routine logs, temporary dependencies or historical audit bundles. Do not assume any volume is disposable before review.

Release bundles include exact deployed commit, source, deployment scripts, Dockerfiles/Compose, migrations, dependency locks, immutable image digests and either retained runnable images or demonstrably reproducible build artifacts. Recovery must not depend solely on GitHub or old package availability. Preserve matching releases for all retained recovery points and current deployment. Coordinate backup, deployment and configuration changes to avoid mismatched state; use a consistent PostgreSQL snapshot for any exact data comparison metrics.

Each bundle has a versioned manifest: unique backup ID, snapshot time (UTC), completion time, tier, release reference, PG/image version, Alembic revision, file inventory, sizes, SHA-256, encryption recipient identifier (not secret), and required dependencies. Record remote object version, retention and validation outcome in independently accessible metadata. Keep sensitive manifest content encrypted; external metadata must not disclose credentials or personal data. Do not assume a checksum or encryption alone authenticates origin; review provenance and trusted version selection.

## 4. Encryption and recovery access

Use `age` asymmetric client-side encryption. Production has public recipient key(s), never private decryption keys. Upload encrypted objects only. Restrict plaintext staging (0700 directories/0600 files or equivalent), avoid logging secret content, and clean up after failures, interruption and restart. Do not claim ordinary file deletion is secure erasure; assess staging medium and encryption at rest.

Maintain two independently accessible protected copies of private recovery material: primary MFA-protected password manager and emergency encrypted offline storage. Avoid circular recovery dependencies. Verify both copies by actual decryption. Recovery credentials, owner access and MFA recovery codes stay outside production. Separate upload/verification, recovery read/download, and administrative/retention credentials. Production cannot delete historical objects, shorten/bypass retention or administer the bucket. Minimize permissions and verify actual capabilities. No external KMS required. Document and test rotation; retain historical keys while any needed archive depends on them. Compromise requires assessment and appropriate credential/key rotation; rotation does not protect already stolen archives.

## 5. Retention and object protection

| Tier | Selection | Retention |
|---|---|---|
| Intraday | Every four hours | 7 days |
| Daily | One daily point | 30 days |
| Weekly | One weekly point | 90 days |
| Pre-deployment | Before state/schema-changing deployment | 30 days |
| Release bundles | Each production release | While current or referenced by retained backups |

Promote scheduled points rather than duplicate dumps. Candidate schedule: 00:00 UTC daily and Sunday 00:00 UTC weekly; define missed-slot behavior and exact UTC expiration in detailed design. Approximately 74 regular recovery points at steady state, excluding extra backups and cleanup lag. Maximum ordinary DB history 90 days; no permanent historical DB archives. Governance Object Lock for the applicable retention interval, with safe default bucket protection, independent policy administration and automated lifecycle cleanup. Validate that actual object versions expire, not merely disappear from listings. Verify protection without granting production bypass or deletion rights. Retain release bundles and keys until dependency checks permit removal. Test expiration using isolated short-retention objects, not production policy changes. Provider capability and privacy implications require validation; EU region alone does not establish GDPR compliance.

## 6. Backup automation

Use one host-level orchestrator with systemd timer (persistent scheduling), manual invocation and deployment integration; independent of FastAPI/frontend/Caddy availability. UTC slots 00/04/08/12/16/20. Reuse Stage 20 tooling where suitable. No application schema change for backup automation.

Pipeline: acquire coordinated lock; preflight dependencies/resources; determine actual release/schema; create consistent DB archive and required globals; capture configuration; generate manifest/checksums; locally validate archive; encrypt; upload; remotely verify exact object version, size, content checksum, retention and required release availability; atomically publish success evidence; clean staging and release lock. `pg_restore --list` is structural evidence only, not proof of restore. S3 ETag is not generally SHA-256; use supported content checksum or actual byte verification. A backup is successful only after remote verification.

Retry transient failures after 5, 15 and 30 minutes (delays between attempts); distinguish terminal failures, bound run time and staging, reuse valid encrypted output for upload retries. Design idempotent retry and unique version handling, interrupted uploads, reboot cleanup, missed schedules and lock contention. Never silently report skipped or failed work as success. Maintain bounded encrypted retry staging; remove verified local archives; no long-term local archive history. Set capacity checks, timeouts and resource limits based on measurements and configurable thresholds. Protect service availability as data grows.

Use coordinated deployment/configuration locking across snapshot creation and deployment transitions; avoid deadlocks in nested pre-deployment calls. Require verified pre-deployment backup before state/schema-changing deployments, block on failure, prepare target release bundle before deployment, and create verified post-migration backup. Deployment rollback must consider writes after the pre-deployment snapshot; prefer safe forward fix or compatible rollback when possible rather than automatic destructive restore.

## 7. Observability and CP6 handoff

Provide structured backup/restore stage logs, current execution status, historical results and independently accessible freshness evidence. Statuses: RUNNING, RETRY_PENDING, SUCCESS, FAILED, SKIPPED_LOCKED; restore acceptance: PASSED, FAILED, INCONCLUSIVE, NOT RUN. Keep last successful snapshot separately from latest attempt; atomic state updates; no secrets or user content in logs. Provide CLI/status interface and documented monitoring integration contract. Record backup ID/type, timestamps, durations per stage, release/schema/PG versions, bytes, retry counts, failure classification, verified object version/retention, next schedule and cleanup status. Report transfer progress only when measurable. Restore evidence includes source backup, duration, checks, failures and cleanup. Preserve historical failures and inconclusive outcomes.

Freshness: warning at 4.5 hours; critical when 6-hour RPO is exceeded; missing/unknown evidence must not be healthy. Monitor failed jobs, checksum/lock failures, overdue restore tests, resource consumption, archive growth, restore duration and RTO trend. CP5 establishes signals and independent remote freshness evidence; CP6 delivers private Backup & Recovery Dashboard, historical charts, external monitoring and alerts independent of the production host. Dashboard includes current phase, last verified recovery point, next schedule, success history, restore readiness, storage/retention, infrastructure backup state and unresolved failures. Grafana/Prometheus or Zabbix are candidates, not approved selections. No public metrics or secrets. Preserve TLS renewal verification for CP6 and SMTP IP allowlist verification for CP7; both must be resolved before final production acceptance.

## 8. Restore verification and schema evolution

| Level | Cadence |
|---|---|
| Archive and remote integrity | Every backup |
| Actual database restore from latest off-site encrypted archive | Weekly |
| Application recovery, historical backup and forward recovery | Monthly |
| Clean-host full DR drill | Quarterly and before public launch |

Use semi-automated recovery: administrator authorizes protected key/access; scripts download exact remote version, decrypt, verify manifest/files, restore and generate evidence. No private key on production. Local protected environment for routine tests is preferred; exact environment pending review. Use compatible PostgreSQL/image and matching application release. Restore into clean isolated DB, recover globals/roles first as needed, preserve ownership and ACLs, validate schema, constraints, indexes, sequence state, data metrics, role memberships, object/column privileges, runtime connectivity and key tenant invariants. Do not repeat all prior acceptance cases absent engineering reason; escalate discrepancies to targeted or broader regression tests.

Historical Recovery: restore full old schema/data and matching historical app. Forward Recovery: restore historical state first, then execute retained migration chain to explicitly selected current stable revision/release; validate schema, data transformations and security before service readiness. Preserve migrations and their dependencies across retention window; do not assume every migration is replayable without testing. Test significant schema changes against pre-migration restored data. Pre-deployment Recovery: demonstrate safe recovery of prior state; account for post-deployment writes. Test old/new keys after rotation, tooling changes and relevant PG major upgrades. Old backups remain valid for their historical state; migrations cannot recreate changes after snapshot. Universal selective data recovery is deferred.

Negative tests: corruption, wrong/missing key, missing manifest/files, checksum mismatch, missing roles/releases, wrong ACLs or revision, incompatible release, insufficient resources, interruption and cleanup. Fail closed. Use synthetic fixtures where practical; actual production archives required for acceptance of off-site restore. Isolate restored production data, disable public access, live SMTP, production jobs and production storage write credentials; block unintended network side effects. Use test accounts for behavioral checks. Remove temporary containers, volumes, plaintext and credentials after tests, including failure paths.

## 9. Security Reconciliation Gate — mandatory unresolved design

Historical restore may resurrect permanently deleted accounts, revoked sessions, old passwords, bans, pending deletion state and entitlements. Session invalidation alone is insufficient. Review existing account lifecycle and identify independent durable evidence of security changes after snapshot, or an approved fail-closed alternative. Candidate minimal deletion/security journal is not approved for implementation; evaluate stable non-reused identity, event durability/ordering, privacy, retention, failure modes and recovery availability. Any application/schema change requires separate approval. No reopening until security state is reconciled or access is safely blocked pending resolution. Test recovery of post-snapshot deletion, revocation, password change, ban and entitlement changes; ensure no accidental resurrection or wrong-user action. Distinguish infrastructure loss from compromise; select trusted backup, rotate affected credentials, invalidate sessions and assess key exposure. No simulated offensive security exercise required.

## 10. Full Disaster Recovery Drill

Initial drill on a new clean Hetzner VPS, without old host access or provider snapshots. Future cross-provider drill is planned; first drill does not prove independence from Hetzner account access. Source only independently retained bundles, Recovery Kit and documented prerequisites. No production DNS change, public traffic, real email or production job execution. Use private access and isolated test configuration. Separate approval for provisioning and all production operations.

Phases: initialize and start clock; provision clean host; recover artifacts; recover DB; recover application; security reconciliation; acceptance and readiness; verify backup automation against isolated storage; document cutover and clean up. Measure each phase and total elapsed time from initialization, including delays; separate technical readiness from actual DNS/TLS/SMTP cutover. Illustrative four-hour budget: initialization 15m, infrastructure 30m, artifacts 30m, database 30m, application 35m, acceptance 40m, cutover allowance 10m, contingency 50m. This is not measured evidence. Record snapshot age at simulated incident time. If missing artifacts require consulting old production, record failure and remediate before repeating.

## 11. Recovery Runbook

Include incident assessment (least destructive adequate remedy), independent access, trusted recovery point selection, infrastructure, DB, application, security reconciliation, verification, production cutover, post-recovery protection and incident closure. Provide actual verified commands and prerequisites after implementation, decision points, failure/fallback paths, secret handling, escalation and explicit approvals for destructive actions. Include ordinary loss and security compromise paths; preserve surviving newer data when possible. Cutover requires security and acceptance gates, prevention of concurrent writers, DNS/TLS and Brevo allowlist checks, and restored backup/monitoring protection. Test DNS/TLS cutover separately where safe; do not claim live cutover tested by isolated drill.

Gates: access; trusted compatible backup; isolated infrastructure; DB readiness; application readiness; security reconciliation; recovery acceptance; authorized cutover; operational protection. Do not open service on failed or inconclusive mandatory checks. Restore public registration state according to approved policy (currently disabled).

## 12. Implementation decomposition

| Checkpoint | Deliverable |
|---|---|
| CP5.1 | Read-only baseline review and gap analysis |
| CP5.2 | Independent storage, account/access/retention capability validation |
| CP5.3 | Encryption and Recovery Kit, two-key-copy recovery verification |
| CP5.4 | Backup bundles, releases, globals, configuration and remote verification |
| CP5.5 | Automation, resource safeguards, deployment integration |
| CP5.6 | Restore verification, historical/forward/pre-deployment scenarios |
| CP5.7 | Security reconciliation design and approved implementation |
| CP5.8 | Full clean-host DR drill |
| CP5.9 | Runbook, evidence, final acceptance and CP6 handoff |

Complete the Security Reconciliation design before CP5.4 implementation. Keep CP5.7 as the checkpoint for separately approved implementation and resolve the gate before DR acceptance. CP5-F01 remains open, with CP5.5 proposed for remediation subject to approval. Verify account maintenance operationally before public launch. Each checkpoint has separately approved specification, actual evidence, review and acceptance. No production action, key generation, irreversible policy, commit or push merely because it appears here.

## 13. Acceptance inventory and Definition of Done

All below are mandatory unless explicitly scoped to subsequent CP6/CP7. Derive executable case IDs, expected outcomes, evidence and results in implementation specs; no claim of passing before execution.

| ID | Acceptance requirement |
|---|---|
| A01–A04 | Complete scope; globals/ACL recovery; configuration/secrets recovery; independent release availability |
| B01–B04 | Independent storage operational; production deletion/bypass rejected; Object Lock verified; lifecycle expiration verified |
| C01–C04 | Encrypted off-site objects only; private key absent on production; both key copies tested; rotation and historical key recovery verified |
| D01–D06 | Schedule; manual run; retry/negative cases; resource/locking; deployment integration; mandatory remote verification |
| E01–E06 | DB restore; application recovery; historical recovery; forward recovery; pre-deployment recovery; security model retained |
| F01–F04 | Deleted accounts not silently restored; revoked sessions invalid; password/ban/entitlement states reconciled; isolation verified |
| G01–G06 | Clean host; independence from old production; RPO measured; technical RTO measured and within target for normal loss drill; backup automation recovered; no production side effects |
| H01–H05 | Practically verified runbook; durable evidence; CP6 handoff; no unresolved mandatory cases; cleanup verified |
| O01–O06 | Backup and restore execution visibility; historical metrics; independent freshness; recovery duration; monitoring integration contract; CLI/status evidence |

CP5 is done only when production backup architecture operates, actual off-site encrypted restore and all mandatory security/retention/automation scenarios pass, clean-host drill meets technical objectives, runbook and evidence are accepted, and changes reviewed/committed under explicit authorization. Preserve failures and inconclusive results; do not weaken criteria to close the stage. CP6 dashboard/external alerts and CP7 final production readiness remain mandatory before public launch. No automatic registration enablement.

## 14. References and evidence handling

Start with `docs/stage-24-cp4-6-domain-https-closure.md`; also review `docs/stage-24-cp4-5-functional-acceptance.md`, `docs/stage-24-cp4-5-7-2-api-authorization.md`, `docs/stage-24-cp4-5-7-3-session-invalidation.md`, `docs/stage-24-cp4-5-7-4-database-tenant-integrity.md`, `docs/stage-20.md` and original deployment plan/docs.

Private historical evidence (do not copy into Git or modify): `/Users/olehsydor/myway-audit-evidence/2026-12-07-cp4574/` manifest SHA-256 `9111646e7ba0b2bf3ecb99b72b457fe970ccbae143b3499c20915eb5f8f8f098`; `/Users/olehsydor/myway-audit-evidence/2026-12-09-cp45743-behavioral-88me8kh0/` (4,392 files, 130,850,438 bytes), manifest SHA-256 `8a0cbec207f144a982a16e51c49c13e224f3581b747647d082efa5c032bf8a52`.

Deferred: F2 editing, last-active-layout restoration, API schema consistency, strict input validation, Audit Tooling Consolidation, PostgreSQL Schema Round-trip Semantic Equivalence, invitations feature and universal selective recovery. No unrelated implementation.

This specification is based on the approved conversation and historical handoff, not a fresh inspection of the repository or production. All operational assertions requiring current evidence remain subject to CP5.1 or separately authorized checks.
