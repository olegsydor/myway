# MyWay — Stage 24, CP5.1: Baseline Review & Gap Analysis

**Date:** 2026-12-10  
**Status:** Proposed execution task for Codex; read-only review only.  
**Parent specification:** `docs/stage-24-cp5-backup-disaster-recovery-spec.md`.

## 1. Objective

Establish an evidence-based inventory of existing backup, restore, deployment, database security and account lifecycle mechanisms. Identify gaps against the approved CP5 architecture and recommend the smallest safe implementation changes. Do not implement or deploy anything in CP5.1.

## 2. Authorization and baseline

Work in `/Users/olehsydor/Projects/myway`, repository `olegsydor/myway`, branch `master`. Historical accepted documentation HEAD: `c263afccaed788185dcc400373afebde378354e1`; deployed release: `5180368da6cb815d9cc5ca8dda1db9054c25b2af`. Recheck local status and distinguish any newly supplied documentation from pre-existing changes. Do not fetch, checkout, reset, clean, stage, commit or push without separate approval. Local read-only Git inspection is permitted; cached origin/master is not proof of current remote state. Preserve the four pre-existing untracked files listed in the parent spec. Do not overwrite historical evidence.

Allowed: inspect local tracked/untracked relevant documentation and code, read-only Git metadata, static analysis and comparison of historical release files available locally. Do not run application services, tests, migrations, backup/restore commands or deployment scripts in this review. Do not SSH to production, query production databases, access live provider accounts or read production secrets without a separately approved explicit read-only scope. No installs, registrations, keys, bucket changes, infrastructure provisioning, source edits or migrations. Produce the report in the Codex response; save a documentation file only after approval of its location and content. Never expose credentials or secret values. If evidence is unavailable, mark it unknown and describe the minimal separately authorized verification needed.

## 3. Inputs

Read the parent spec first, then `docs/stage-24-cp4-6-domain-https-closure.md`, Stage 20 documentation, original Stage 24 plan, production deployment documents, CP4 functional/API authorization/session invalidation/database tenant integrity reports listed in the parent. Locate actual scripts/configuration through repository inspection rather than assume filenames. Private evidence paths in parent are references only; do not copy or modify bundles, and do not inspect sensitive raw evidence without need/authorization.

## 4. Review work packages

### R01 — Repository and deployment provenance

Report branch, HEAD, cached origin/master, working tree classification and availability of accepted deployed commit locally. Locate release metadata, deployment scripts, Compose/Caddy configurations, production overrides, migration invocation, symlink switching and rollback behavior. Explain how to identify actual deployed commit and Alembic revision without conflating repository HEAD. Distinguish documented facts from current live state. Identify coordinated lock and pre/post-deployment backup integration points, including failure/deadlock risks.

### R02 — Stage 20 backup/restore tooling

Locate actual entry points and trace invocation, inputs, output format, archive scope, PostgreSQL client/server compatibility, permissions, checksums, error propagation, exit codes, cleanup and isolated restore behavior. Determine whether roles, ownership, ACLs, globals, sequence state and configuration are preserved. Identify what is reusable unchanged, adaptable or missing. Compare historical PG 17.10 verification with accepted production 17.12; propose relevant validation, not an unsupported compatibility claim. Identify any unsafe assumption about archive listing versus actual restore.

### R03 — Database security and global objects

Inventory role bootstrap, role separation/membership, object ownership, object and column ACLs, default privileges, required extensions/settings/tablespaces and migration identities from available evidence. Identify a minimal backup execution identity without expanding application runtime role. Compare protected globals export versus reproducible bootstrap, including secret-bearing role passwords and restore order. Recommend targeted post-restore checks against accepted CP4 security contract, without repeating 663 cases by default. No live privilege changes.

### R04 — Configuration, secrets and persistent state

Inventory all Compose services, named volumes, bind mounts, persistent data, host configuration, systemd units, environment variable names (never values), Caddy/TLS state, firewall, DNS, SMTP and external service dependencies. Classify each item as backup-required, reproducible, provider-managed or unknown. Identify source of truth, update triggers and recovery dependencies. Explicitly flag any undocumented volume or secret whose loss would prevent recovery. Review staging risks and adaptable resource requirements; do not hard-code current 80 GB plan.

### R05 — Release and migration recoverability

Inventory exact release artifact creation, dependency locks, image pinning, source and migration history. Determine gaps to independent release bundles and historical executable availability. Review migrations for dependencies on application code, external state, data transformations or irreversible changes. Propose Historical, Forward and Pre-deployment Recovery test paths using retained releases and explicit target revisions. Do not execute migrations or introduce sample schema changes. Invitations remain out of scope.

### R06 — Independent storage and encryption design gaps

Compare existing tooling with Backblaze B2 EU candidate, S3-compatible transport, exact object version identification, content checksum verification, Governance Object Lock, 7/30/90-day retention and pre-deployment 30-day tier. Identify provider-specific checks required in CP5.2, including registration/billing, region, least privilege, inability to delete/bypass, lifecycle expiration and default lock. No provider account actions. Identify age integration, key-copy recovery, credential separation, protected plaintext staging, dependency-aware release/key retention and provenance gaps. Do not generate keys or choose irreversible policies.

### R07 — Automation and observability

Assess current scheduling, locking, retry, timeout, status, log and deployment mechanisms. Map gaps to one host orchestrator, UTC four-hour schedule, persistent timer, bounded retries/staging, verified remote success and pre/post-migration integration. Propose structured status/evidence contract and independent freshness signal, warning 4.5h/critical beyond 6h. Cover running stages, measured progress, history, backup/restore duration, size, retention, failures and unknown states. Identify CP6 dashboard/alerting dependencies; do not choose monitoring stack or build dashboard.

### R08 — Account lifecycle and Security Reconciliation

Trace actual account deletion request/cancel/finalization, identity generation, session revocation, password changes/resets, bans, entitlements and relevant background jobs from local source. Identify which state may roll back after historical restore and whether independently durable evidence already exists. Assess a minimal journal or fail-closed alternative, including stable identity, post-snapshot event loss, ordering/durability, privacy, retention and access blocking. Distinguish proven facts from hypotheses. Recommend concrete recovery acceptance scenarios and separately approved design decisions. Do not add application features or migrations. A lack of evidence must remain an explicit blocker, not be treated as solved by session invalidation.

### R09 — Recovery environment, runbook and acceptance mapping

Assess requirements for protected local periodic restores and a clean VPS drill, without connecting to or provisioning hosts. Identify isolation controls (no public access, SMTP, production jobs or live write credentials), clean-host dependencies, recovery artifact access, DNS/TLS/Brevo cutover, backup automation recovery and cleanup. Map all parent acceptance categories A–H and O to current evidence/gaps, proposed tests and checkpoint ownership. Distinguish technical RTO from untested end-to-end cutover and same-provider drill from cross-provider independence.

## 5. Required report

Return an English report titled **CP5.1 — Baseline Review & Gap Analysis** with the following sections:

1. Executive summary and recommended next checkpoint; explicit scope actually inspected.
2. Repository baseline and discrepancies, with working-tree preservation statement.
3. Evidence inventory (file paths, line ranges/symbols, commit where applicable; no secret values).
4. Existing architecture and backup/restore/deployment flow, including security boundary.
5. Backup scope inventory (component, source of truth, classification, recovery method, status, evidence).
6. Gap register (unique ID, requirement, existing behavior, evidence, gap, severity, proposed remediation, owning CP5.x, dependencies, approval required).
7. Reuse plan for Stage 20 and existing deployment tooling (reuse/adapt/new/unknown, rationale).
8. Security Reconciliation analysis and decisions required, including residual risks and fail-closed behavior.
9. Acceptance traceability matrix for parent A–H/O requirements (already supported by evidence, partial, missing, unknown; distinguish review from execution acceptance).
10. Proposed implementation sequence, blockers and exact minimal next-step verification requests (including separately authorized live read-only checks where necessary).
11. Explicit non-actions, limitations, unresolved questions and overall review outcome.

Severity: BLOCKER (prevents safe recovery/acceptance), HIGH (material reliability/security gap), MEDIUM (operational gap), LOW (minor improvement). Evidence labels: OBSERVED_LOCAL, DOCUMENTED_HISTORICAL, INFERRED, UNKNOWN. Every material finding needs a source or explicit uncertainty. Do not claim production verification based on repository docs, and do not mark future tests passed.

## 6. CP5.1 acceptance criteria

| ID | Required outcome |
|---|---|
| BR-01 | Repository baseline and historical deployed baseline correctly distinguished |
| BR-02 | Relevant Stage 20 backup and restore code reviewed; reuse plan grounded |
| BR-03 | Deployment and migration flow reviewed; lock/pre/post backup gaps identified |
| BR-04 | DB role/ACL/globals recovery requirements mapped |
| BR-05 | Persistent data/configuration/secrets inventory classified, unknowns explicit |
| BR-06 | Independent release and migration-chain gaps identified |
| BR-07 | Storage/encryption/retention capability checks planned without external mutations |
| BR-08 | Scheduling, resource, retry, observability and CP6 integration gaps mapped |
| BR-09 | Security reconciliation risks and design options documented, not silently resolved |
| BR-10 | Recovery isolation, runbook, RPO/RTO and drill dependencies mapped |
| BR-11 | Parent requirements traceable to proposed implementation and evidence |
| BR-12 | No unauthorized actions, changes or secret disclosure; historical evidence preserved |

A completed review may have open implementation blockers; these are the purpose of gap analysis. Mandatory review coverage cannot be marked passed when evidence is missing; mark INCONCLUSIVE and request a bounded follow-up. CP5.1 acceptance does not imply CP5 implementation acceptance.

## 7. Stop and handoff

Stop after delivering the report. Do not proceed to CP5.2, register Backblaze, change infrastructure, generate recovery keys or implement findings. Do not create commits or push. Obtain Oleh's review and approval of the gap analysis and subsequent checkpoint scope. Preserve public registration disabled and outstanding TLS renewal/SMTP allowlist verification. No unrelated backlog work.
