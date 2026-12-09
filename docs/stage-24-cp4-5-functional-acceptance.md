# Stage 24 — CP4.5 Functional Acceptance

Repository documentation baseline `75b3c93000e901ad1dd36713905db1c72388fd21` on `master`. Source-review baseline and later accepted production application release `5180368da6cb815d9cc5ca8dda1db9054c25b2af`. Alembic head in the accepted release migration graph `a24b01e4b901`. The production origin was `https://mywaygraph.com` and registration remained disabled.

Production results below are operator-confirmed. The 157 checks span historical acceptance dates. Repository references describe source behavior at the later release. Documentation preparation and independent review did not verify the live production Alembic stamp or rerun production probes or application tests.

## Acceptance results

| Checkpoint | Scope | Result |
|---|---|---|
| CP4.5.1 | Authentication and session lifecycle | 10/10 PASS |
| CP4.5.2 | Password recovery | 10/10 PASS |
| CP4.5.3 | Graph workspace operations | 15/15 PASS |
| CP4.5.4 | Layouts, groups, and annotations | 19/19 PASS |
| CP4.5.5.0 | Administrative account provisioning | 30/30 PASS |
| CP4.5.5 | Data portability | 14/14 PASS |
| CP4.5.6.1 | Free plan restrictions | 8/8 PASS |
| CP4.5.6.2 | Pro entitlements and downgrade | 12/12 PASS |
| CP4.5.6.3 | Account lifecycle | 28/28 PASS |
| CP4.5.7.1 | UI Tenant Isolation | 11/11 PASS |

Aggregate: **157/157 accepted manual checks**, including the previously documented 30 provisioning checks. The 30 provisioning checks are included once in this total.

## CP4.5.1 — Authentication

Accepted on December 2, 2026. The public HTTPS acceptance record lists production release `22a54260eba7b4a570be84b55bd1be7de52fa7a6` for that date. [Public HTTPS acceptance](stage-24-cp4-3-public-https.md)

Covered anonymous access, disabled registration, invalid credentials, successful login, workspace access, reload, new tab, logout, protected workspace access, and repeat login.

Cookie security attributes were operator-confirmed. Exact cookie expiration values were not recorded during this manual acceptance.

Old-session replay was verified separately. See [CP4.5.7.3](stage-24-cp4-5-7-3-session-invalidation.md).

## CP4.5.2 — Password Recovery

Accepted on December 4, 2026. The available records do not establish whether password recovery was tested before or after that day’s provisioning rollout.

Covered Forgot Password, recovery request, actual Brevo delivery, sender identity, production origin, reset page, successful reset, rejection of the old password, successful new-password login, and rejection of token reuse.

## CP4.5.3 — Graph Workspace

15/15 PASS.

Covered graph navigation, node and edge creation/editing/deletion, self-loop and cycle rejection, search, filters, persistence, deletion protection, and cleanup.

Observation: F2 did not initiate editing. Subsequent source review established that F2 was intentionally excluded from the completed Stage 14 implementation. The [Stage 14 completion record](stage-14-checkpoint-1.md) records the deferral.

## CP4.5.4 — Layouts, Groups, and Annotations

19/19 PASS:

- Layouts: 8/8.
- Groups: 3/3.
- Annotations: 8/8.

Covered layout creation/switching, positioning, Save, Discard, Save as New, recovery, cleanup, group management and movement, rectangle/ellipse/text annotations, metadata, styles, interaction modes, persistence, and isolation.

Known deferred UX behavior: browser reload opens the default layout rather than necessarily the last active layout.

## CP4.5.5.0 — Administrative Account Provisioning

30/30 PASS.

The December 4, 2026 provisioning rollout and acceptance record identifies `5180368da6cb815d9cc5ca8dda1db9054c25b2af` as the new active release. [Accepted provisioning report](stage-24-cp4-5-5-0-account-provisioning.md#production-acceptance-and-closure)

Synthetic accounts A and B were provisioned while public registration remained disabled.

## CP4.5.5 — Data Portability

14/14 PASS.

Covered:

- Workspace export.
- Import into an empty account.
- Restore/Replace of a non-empty workspace.
- Destructive-operation warning.
- Safety export.
- Cancellation without modification.
- Confirmed restoration.
- Independence of the source workspace.
- Invalid JSON rejection.
- Invalid edge reference rejection.
- Persistence after reload and logout/login.

Invalid-input rejection did not demonstrate rollback after a partially executed database write.

## CP4.5.6 — Plans and Account Lifecycle

48/48 PASS.

Free plan: 8/8.

Validated Free limits, including 300 nodes, three layouts, and 15 annotations per layout, as covered by the accepted checks.

Pro entitlements: 12/12.

Validated manual Pro grant, additional layout creation, persistence, user isolation, revocation, downgrade without deletion of existing layouts, and enforcement of Free limits after downgrade.

Automatic entitlement expiration was not tested during this acceptance.

Account lifecycle: 28/28.

Validated administrative block/unblock, password change, session effects, account deletion request, cancellation, workspace preservation, and isolation from the other account.

Physical account purge was not performed.

## CP4.5.7.1 — UI Tenant Isolation

11/11 PASS.

Accounts:

- A: user ID 3.
- B: user ID 4.

Validated independent visibility and manipulation of graph nodes, edges, search results, layouts, annotations, exports, and persistence.

Distinct synthetic markers were used, including:

- `ISOLATION_ONLY_A`
- `ISOLATION_ONLY_B`
- `Private Layout A`
- `Private Layout B`
- `Private Annotation A`
- `Private Annotation B`

No unauthorized cross-account visibility or modification was observed in the tested UI scenarios.

## CP4.5.8 — Documentation & Closure

**CP4.5 Functional Acceptance is ACCEPTED.** All mandatory functional acceptance requirements are satisfied. CP4.5.7 Multi-user Data Isolation is accepted within the documented UI, API, session, and database scopes. CP4.5.8 Documentation & Closure is completed. No unresolved mandatory CP4.5 blocker remains. The coverage limits and deferred work below still apply. This decision covers CP4.5 only. Complete Stage 24 acceptance and production readiness remain separate decisions.

### Reconciled checkpoint hierarchy

| Checkpoint | Scope and supporting acceptance record | Status |
|---|---|---|
| CP4.5.1 | [Authentication and session management](#cp451--authentication), including closed public registration | ACCEPTED |
| CP4.5.2 | [Email delivery and password recovery](#cp452--password-recovery) | ACCEPTED |
| CP4.5.3 | [Graph editing and navigation](#cp453--graph-workspace) | ACCEPTED |
| CP4.5.4 | [Layouts, groups, and annotations](#cp454--layouts-groups-and-annotations) | ACCEPTED |
| ↳ CP4.5.5.0 | [Administrative account provisioning](stage-24-cp4-5-5-0-account-provisioning.md#production-acceptance-and-closure), prerequisite to Data Portability | ACCEPTED |
| CP4.5.5 | [Data export, import, and restore](#cp455--data-portability) | ACCEPTED |
| CP4.5.6 | [Account settings and entitlements](#cp456--plans-and-account-lifecycle) | ACCEPTED |
| ↳ CP4.5.6.1 | Free plan restrictions, 8/8 | ACCEPTED |
| ↳ CP4.5.6.2 | Pro entitlement lifecycle, 12/12 | ACCEPTED |
| ↳ CP4.5.6.3 | Account lifecycle, 28/28 | ACCEPTED |
| CP4.5.7 | Multi-user Data Isolation across the following four checkpoints | ACCEPTED |
| ↳ CP4.5.7.1 | [UI and workspace isolation](#cp4571--ui-tenant-isolation), 11/11 | ACCEPTED |
| ↳ CP4.5.7.2 | [API authorization and cross-tenant access](stage-24-cp4-5-7-2-api-authorization.md) | ACCEPTED |
| ↳ CP4.5.7.3 | [Server-side session invalidation](stage-24-cp4-5-7-3-session-invalidation.md) | ACCEPTED |
| ↳ CP4.5.7.4 | [Database Tenant Integrity](stage-24-cp4-5-7-4-database-tenant-integrity.md), including static review, read-only production catalog evidence, isolated behavioral acceptance, cleanup, and final documentation | ACCEPTED |
| CP4.5.8 | CP4.5-wide documentation and formal closure | COMPLETED |

### Separate acceptance inventories

| Inventory | Result and counting scope |
|---|---|
| Functional acceptance | **157/157** operator-confirmed manual checks through CP4.5.7.1. The 30 Administrative Account Provisioning checks are included once. The CP4.5.6 parent count of 48 is the sum of its three child counts. |
| API authorization | **44/44** production API probes. Baseline and positive controls, fixture cleanup (8/8), final inventory (2/2), and adjusted baseline comparison (2/2) remain separate supporting checks. |
| Server-side session invalidation | **9/9** functional scenarios. Historical probe classifications and procedural limitations remain in the source report. |
| Database Tenant Integrity | **663/663** distinct accepted live cases, comprising 364 expected rejections and 299 expected successes and controls. Offline checks and historical attempts are outside this total. |

The accepted application release for the API, session and database records is `5180368da6cb815d9cc5ca8dda1db9054c25b2af`. The database audit used PostgreSQL 17.12 and Alembic head `a24b01e4b901`, with production read-only catalog evidence and isolated behavioral testing. The earlier operator-confirmed functional checks span their recorded acceptance dates and release evidence.

### Coverage limits and evidence qualifications

- **SI-04.** Functional acceptance rests on the observed HTTP 401 with `session_expired`. The original probe classification remains **INCONCLUSIVE**. HTTP 202 for the reset request was not directly observed. Continuity of the original B1 control session between SI-01 and SI-02 and completion of local replay-probe cleanup were not independently confirmed.
- **API and recovery evidence.** The API checkpoint verified its recorded final inventories and adjusted baseline comparisons. It did not independently establish a byte-level database comparison. The timing of password recovery relative to the provisioning rollout was not independently established.
- **Database and application boundaries.** Independent enforcement of `uq_edges_user_id_id` remains catalog-only. RLS is absent in the audited configuration. The shared runtime role could read the two specified synthetic rows in BND01. Application authorization remains the tenant-visibility boundary. These findings apply to the approved cases and configuration.

### Deferred work and scope exclusions

Approved deferred work includes [F2 editing](stage-14.md#agreed-f2-deferral), last-active-layout restoration, API schema consistency and strict input validation, and the Audit Tooling Consolidation backlog. PostgreSQL Schema Round-trip Semantic Equivalence is a proposed research direction. The accepted database findings cover only the four reviewed CHECK equivalences under their documented conditions.

Automatic Pro expiration, physical production account purge, and production rollback after a partially executed Restore were outside the recorded acceptance exercises. These are coverage exclusions. No unresolved mandatory acceptance blocker was identified.

### Handoff

The next checkpoint is **CP4.6 — Documentation & Closure**, covering the broader CP4 Domain and HTTPS scope. It requires separate authorization.
