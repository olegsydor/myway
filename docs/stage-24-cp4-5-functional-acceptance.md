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
