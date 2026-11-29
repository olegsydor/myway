# Stage 24 · CP4.1.4 · Production database ACLs

Base commit `48642f8b6e103c85ccba61582f958c2fc0a67dc7`. Accepted CP3 deployment
`b2feb554f5bcdeff48ddc236a31717a9f89a8e51` at database revision `a24a01e4b901`.
This checkpoint proposes deployment of `a24b01e4b901` after approval.
Production HBA, passwords, role topology and product behavior are outside this change.

## Schema contract

`myway_migrate` owns the schema and application objects. New production migrations
must grant each required permission explicitly to `myway_runtime` when creating or
replacing an object. Newly created tables and sequences have no runtime defaults.
Use the smallest applicable operation set and cover it with tests under the actual
runtime login. Ordinary development migrations still work without production roles.

| Runtime object | CP3 | CP4.1.4 |
| --- | --- | --- |
| `alembic_version`, `node_types`, `edge_types` | SELECT, INSERT, UPDATE, DELETE | SELECT |
| `auth_action_tokens`, `auth_rate_limits`, `auth_sessions` | SELECT, INSERT, UPDATE, DELETE | SELECT, INSERT, UPDATE, DELETE |
| `edges`, `layouts`, `nodes`, `users` | SELECT, INSERT, UPDATE, DELETE | SELECT, INSERT, UPDATE, DELETE |
| `entitlement_grants` | SELECT, INSERT, UPDATE, DELETE | SELECT, INSERT, UPDATE on `revoked_at` only |
| `layout_annotations`, `layout_node_positions` | SELECT, INSERT, UPDATE, DELETE | SELECT, INSERT, DELETE |
| ID sequences for `users`, `nodes`, `edges`, `layouts`, `auth_sessions`, `auth_action_tokens` | SELECT, USAGE | USAGE |
| ID sequences for `node_types`, `edge_types`, `entitlement_grants` | SELECT, USAGE | No runtime grants |
| New tables and sequences created by `myway_migrate` | Table DML, sequence SELECT and USAGE | No default runtime grants |

Runtime retains database CONNECT and schema USAGE. CREATE, TRUNCATE, ownership,
grant options and role memberships are outside the runtime contract. The
`entitlement_grants` identity insert works through the existing operator CLI.
Account purge removes entitlement rows through the owner foreign-key cascade.

## Deployment after approval

1. Keep the private CP3 bindings and registration disabled. Use the `prod` helper
   from the [deployment runbook](stage-24-checkpoint-2-runbook.md), including the
   private override. Take the release lock and quiesce API/Caddy and maintenance
   for the migration window. Keep the prior image IDs and release available.
2. Record the current revision, role flags and memberships, database/schema
   privileges, owners, table/column/sequence ACLs and `myway_migrate` default ACLs.
   Use protected operator output. For example, `\dp public.*` and
   `\ddp` in psql show object and default ACLs. Resolve unexpected grants or
   ownership before continuing. Capture no password verifiers.
3. Produce a checksum-verified DB backup and perform the isolated restore drill
   before migrating. Keep the archive private and separate from the release.
   Deliver the approved commit by archive/SCP, verify the checksum and release
   marker, and build or load the uniquely tagged backend and edge images.
4. Start or verify the existing DB under the same Compose project. Run
   `prod run --rm migrate` once. Require `prod run --rm migrate alembic current`
   to report `a24b01e4b901 (head)`; run `alembic check` through the same
   migration service. Compare effective runtime grants with the matrix.
   Use catalog privilege checks on production. The smoke denial probes are for
   disposable data only.
5. Start API/Caddy with the existing loopback binds and registration disabled.
   Verify authenticated health, read-only API and entitlement listing under the
   running runtime identity. Confirm write workflows in disposable acceptance
   using the identical release and grants. Re-enable any previously active
   maintenance only after successful verification.

## ACL rollback

Under the same lock, stop API/Caddy and pause maintenance. While the candidate
migration image is still available, run
`prod run --rm migrate alembic downgrade a24a01e4b901`. This revision's downgrade
restores the documented CP3 object and default grants and moves the revision
marker back one step. Compare the resulting grants with the captured inventory
before restarting the previous API/edge release. If the inventory contained
site-specific ACLs, reconcile that difference explicitly. The downgrade makes
no business-data changes. Restore the database only for a separate data-loss or
corruption incident. A failed transactional ACL upgrade should be diagnosed
before any downgrade or restore.

## Recovery from a logical restore

Restore first into an isolated, replacement database volume. Provision the three
existing role types and database/schema grants through the production bootstrap.
Restore the application archive with `--no-owner --no-privileges` as the
effective `myway_migrate` owner, for example via an authenticated administrator
using `pg_restore --role=myway_migrate`. Confirm ownership and restored
`alembic_version` before connecting the API. Use the approved migration service
with its DB target explicitly pointed at the isolated replacement.

- A restored database at CP3 runs the normal one-shot upgrade to the new head.
- A database already stamped `a24b01e4b901` must run
  `prod run --rm migrate python -m app.commands.database_acl` against the isolated
  target. This checks the revision, production mode, migrator identity, and
  ownership. It reapplies the migration's ACL contract transactionally and
  can be rerun. It performs no business-data changes.
- Compare effective ACLs and default ACLs, check schema drift and representative
  data, and verify authenticated runtime behavior before switching volumes.

The runtime login still powers both API and operator workflows. The ACL change
limits accessible objects and operations within that boundary. Authentication
hardening remains a separate CP4.1.5 change.

## Local acceptance results

Verified on disposable PostgreSQL 17.12 using the actual production-style
administrator, migrator and runtime logins. The two smoke runs used separate
loopback ports and subnets in temporary copies of the checkout.

- Clean bootstrap and populated CP3-style upgrade both passed. The existing
  scenario kept its synthetic accounts across the upgrade, restored the CP3
  grant in the downgrade check, and successfully reapplied the hardened ACLs.
- Both modes verified the effective table/sequence matrix and 22 actual
  SQLSTATE `42501` denials. Each created an internal table and sequence as
  migrator to verify future defaults. Reconciliation was exercised twice
  after removing a required grant from the already-stamped database.
- Both modes passed health, auth, session refresh, graph/layout writes,
  Export/Import/Restore and invalid-restore atomicity, entitlement CLI,
  cleanup, due-account purge including its entitlement cascade, restart,
  and synthetic backup/restore. Registration and verification were exercised
  after ACL hardening in the clean scenario, and before upgrade when preparing
  the existing-volume fixture.
- A separate synthetic recovery rehearsal restored the new-head backup with
  `--no-owner --no-privileges --role=myway_migrate`. Runtime began without
  table access. Reconciliation restored the matrix, representative data was
  present, and `alembic check` reported no new upgrade operations.
- Backend pytest **192/192**. macOS frontend **302/302**. Linux amd64 frontend
  **301/302**, with the previously confirmed baseline failure at
  `applicationMenu.test.ts:105`. Frontend builds and lint passed on both
  platforms, with 14 existing lint warnings.

## Modified file inventory

- Migration and recovery command — `alembic/versions/a24b01e4b901_runtime_acl.py`,
  `app/commands/database_acl.py`, `deploy/init-db.sh`.
- Acceptance and exact-head assertions — `deploy/smoke/run.sh`,
  `deploy/smoke/check.py`, `deploy/smoke/database_acl.py`,
  `tests/test_migrations.py`, `tests/test_standard_graph_types.py`.
- Documentation — this contract and `docs/stage-24-checkpoint-2-runbook.md`.

The ACL reconciliation targets this exact revision and its known application
objects. Inventory and resolve site-specific role memberships, grants and
default ACLs before applying the standard contract. The real production
deployment, recovery rehearsal on production infrastructure, and operator
acceptance require separate approval.
