# Stage 24 · CP4.1.5 · Production database authentication

**Status:** Successfully deployed and manually accepted on 2026-11-30.

Implementation baseline `3a10aeb493cb0cc7b154f16679567c075ec0c0bb`. Previous
production release `05539d21e0b28c806f759dc30b27cdf85e4c2772`. Deployed release
`4c1ae7b6ac498e7fd71ed97bb76197350909e166`. PostgreSQL 17.12 and Alembic
`a24b01e4b901`. The [CP4.1.4 ACL contract](stage-24-cp4-1-4-database-acl.md) still applies.

## Authentication contract

| Connection | CP4.1.4 | CP4.1.5 |
| --- | --- | --- |
| Unix socket | trust | SCRAM-SHA-256 |
| IPv4 and IPv6 loopback | trust | SCRAM-SHA-256 |
| Docker network TCP | SCRAM-SHA-256 | SCRAM-SHA-256 |
| Physical replication | Local and loopback trust entries | Explicit reject on socket and TCP, after confirming no consumers |

The exact production policy lives in `deploy/pg_hba.conf`.

```conf
# MyWay production PostgreSQL. Physical replication is disabled.
local replication all reject
host replication all all reject
local all all scram-sha-256
host all all all scram-sha-256
```

The policy has no includes. Each replication rule precedes the corresponding
ordinary-connection rule. PostgreSQL remains on its internal network with
no published database port. Roles, SCRAM verifiers, object ACLs, and data
remain in the existing volume.

On a clean production volume, Compose supplies `--auth-local=scram-sha-256`,
`--auth-host=scram-sha-256`, and `POSTGRES_HOST_AUTH_METHOD=scram-sha-256`.
The pinned 17.12 entrypoint exports the existing bootstrap password to its
temporary socket-only server's clients. The role bootstrap runs first,
the HBA installer runs last, and normal server startup loads the final
policy. Existing volumes skip both initialization scripts.

Backup and restore clients use disposable `PGPASSFILE` files created inside
the database container in a private directory with umask 077. The helper
escapes colons and backslashes, clears inherited libpq credentials and
routing overrides, disables shell tracing, and removes the file after the
client exits. The drill uses a synthetic password and initializes its
isolated database with local and host SCRAM. The custom archive, SHA-256
check, single-transaction restore, and private archive modes are unchanged.

## Production transition after approval

1. Verify the deployment host identity and a working operator recovery path
   independent of PostgreSQL login, such as authenticated host access and
   the provider console. Keep public access and registration disabled.
   Take the release lock and coordinate maintenance under the
   [deployment runbook](stage-24-checkpoint-2-runbook.md). Keep the accepted
   release and its Compose helper available. The live and candidate helpers
   must use absolute Compose paths for their respective releases and the same
   project, protected env file, and private Caddy override.
2. Inventory the existing HBA before changing anything. Through the accepted
   deployment, run `SHOW hba_file` and inspect `pg_hba_file_rules` as admin
   ordered by rule number, including file names, line numbers, methods,
   addresses, and errors. Read the active file and any included files from
   the host/container, since the view expands includes. Check physical
   replication activity, slots, and external backup/replication configuration.
   Continue only after confirming that rejecting physical replication is safe.
3. Deliver the approved archive and verify its checksum and release SHA.
   Build or load approved candidate images. Use the candidate's
   `deploy/db-client.sh` through the existing live DB service to prove a
   **fresh** admin `SELECT 1` on its Docker-network address, which already
   has a SCRAM rule. Keep an authenticated admin psql session open over this
   path for reload and diagnostics. Continue only if the stored admin
   credential works. Do not print the env file or password verifiers.
4. Take a protected, checksum-verified production backup and perform
   `restore-test` on its exact archive directory using the pinned image.
   Verify the completed restore and successful cleanup. Preserve the active
   HBA and any included files with their ownership and permissions in a
   protected recovery location. For example, use `cp -p` under the PostgreSQL
   OS identity into a directory with mode 0700, and retain an independent
   copy available to the operator if DB login fails.
5. With the retained admin session and authenticated OS access open,
   atomically install the reviewed policy using the PostgreSQL OS user.
   In the following example `prod` is the live Compose helper, `hba` is the
   captured absolute HBA path, and the current working directory is the
   approved candidate release. The helper writes to a temporary sibling,
   preserves the original mode/group, and renames over the active file.

   ```sh
   prod exec -T --user postgres db sh -c "$(cat deploy/install-db-hba.sh)" sh "$hba" \
     < deploy/pg_hba.conf
   ```

6. Before reload, query the candidate's expanded rules and require zero
   `pg_hba_file_rules.error` rows and the four intended rules in order. A
   successful parse checks the file on disk, so also reload with
   `SELECT pg_reload_conf();` from the retained admin session. Test fresh
   authenticated socket, IPv4 loopback, IPv6 loopback if enabled, migrator,
   and runtime connections. For negative probes use a clean environment
   with an empty password source and `psql -w`, and require the intended
   missing-password, invalid-password or replication rejection message.
   Confirm production API health before closing the retained session.
   `pg_isready` is server readiness. A successfully authenticated
   `SELECT 1` is the credential check.
7. Verify the exact existing Alembic head through the migration service,
   compare effective runtime privileges with CP4.1.4, and check read-only
   operator CLI, maintenance readiness, and backup creation. The reconciliation
   command remains available for an already-stamped restored database. Existing
   ACL state does not require a migration for this change.
8. When switching application images, use
   `candidate up -d --wait --no-deps --no-build api caddy`. The release adds
   DB bind mounts, so a dependency-aware Compose operation could recreate
   PostgreSQL unintentionally. HBA takes effect on reload for fresh connections.
   Schedule an explicit same-volume PostgreSQL restart or recreation in a
   controlled window when ready to apply the candidate DB service configuration.
   Retest policy, authentication, health, and data after PostgreSQL returns.

## Rollback and administrative recovery

On parse, connection, or health failure, keep the admin and host recovery
paths open. Restore the saved HBA to the same active path using the same
atomic installer and the PostgreSQL OS identity. Restore any changed
includes if applicable. Reload from the retained session. If SQL access
is lost, use authenticated host or console access to restore the file and
signal PostgreSQL as the PostgreSQL OS user, for example
`pg_ctl -D "$PGDATA" reload` inside the container. Verify fresh admin login
and application health before ending the recovery session. Keep the
existing volume in place. The saved CP4.1.4 HBA reinstates its old trust
rules, so use it only for recovery in the private environment.

## Modified file inventory

- Production policy and bootstrap — `docker-compose.prod.yml`,
  `deploy/pg_hba.conf`, `deploy/init-db-hba.sh`, `deploy/install-db-hba.sh`.
- Backup clients and drill — `deploy/db-client.sh`, `scripts/backup_restore.py`,
  `scripts/backup_restore_drill.py`.
- Acceptance — `deploy/smoke/run.sh`, `deploy/smoke/database-auth.sh`,
  `deploy/smoke/legacy-db.yml`, `deploy/smoke/legacy-db-hba.sh`.
- Documentation — this report.

## Local acceptance results

The tests used disposable environments and synthetic data only. The smoke
runs used separate loopback ports and subnets in temporary checkout
copies. The pinned database image reported PostgreSQL 17.12.

| Check | Result |
| --- | --- |
| Clean initialization | PASS. Production roles and schema initialized without prompts. The hardened policy loaded on normal startup. |
| Populated legacy volume | PASS. Established an authenticated admin session over the existing Docker-network SCRAM rule. Replaced and reloaded the active HBA, rolled back to the saved file and demonstrated the former passwordless socket behavior, reapplied the hardened file, and kept the same authenticated admin backend across the transitions. Synthetic account rows matched before and after. |
| Positive and negative authentication | PASS. Authenticated admin SELECT 1 succeeded on Unix socket, IPv4 loopback, and IPv6 loopback. All three endpoints rejected passwordless clients, incorrect passwords, and physical replication. Hardened policy validation found no parse errors or trust rules. |
| Restart and application workflows | PASS. PostgreSQL was recreated on the same disposable volume, using the production service configuration. The hardened file, authentication probes, API health, and persisted graph/workspace survived. Migrator/runtime TCP, operator grant/list/revoke, cleanup, due-account purge and entitlement cascade passed. |
| Backup and authenticated restore | PASS. Both smoke modes produced and restored a verified custom archive. The backup/restore drill also rejected a corrupted SHA-256 archive, verified private file modes, compared restored schema/data/sequence state, exercised tenant login and graph writes, and removed its isolated containers. |
| CP4.1.4 ACL and recovery | PASS. Both modes retained the expected matrix and 22 privilege denials. A separate synthetic SCRAM restore with `--no-owner --no-privileges --role=myway_migrate` recovered ownership and reapplied ACLs at the existing head; the runtime matrix and `alembic check` passed. |
| Full backend regression | **192/192 passed**. |
| Full frontend regression | macOS **302/302**. Linux amd64 **301/302**, reproducing the known baseline failure at `applicationMenu.test.ts:105`. Build and lint passed on both platforms with 14 existing lint warnings. |

The production cutover and replication preflight are recorded below.
The existing password verifiers and role boundaries were kept. The password-file
helper supports colons and backslashes and rejects CR/LF fields, which cannot
be represented safely in this passfile format. A force-killed client can leave
a protected temporary file until the container is removed, so use graceful
shutdown or remove the container before disposing of the test environment.

The implementation commit contains the twelve files in the inventory above. No migrations,
ACL contract changes, application API changes, or frontend changes are included.

```text
Require SCRAM for production PostgreSQL connections
```

## Production Deployment and Acceptance

The following records the supplied operator results from 2026-11-30. Production
used PostgreSQL 17.12 and remained at Alembic head `a24b01e4b901`. The deployment
introduced no migrations and found no schema drift. Registration and public
access remained disabled.

### Preflight

- Verified production health and available host resources, and acquired the release lock.
- Confirmed PostgreSQL OS-level administrative recovery, independent Hetzner console access, and a fresh administrator connection over the existing SCRAM path.
- Confirmed zero active replication connections, zero replication slots, and no WAL receiver. PostgreSQL was out of recovery.
- Confirmed no MyWay maintenance timers and no required physical replication consumers under the current architecture.

### Release delivery

The release archive SHA-256 matched on Mac and Hetzner.

`1043622e98ff1b82e25ec764b1ed6308e995c5d83381564e7f005ec2d197a7d3`

Candidate Compose configuration validation and the image build passed.
Both images were built for `linux/amd64`.

| Image | Production image ID |
| --- | --- |
| Backend | `sha256:796ea3dba6f398987a64c4d827e37b240460b2b4af6bbfef02dca6be4b016522` |
| Caddy | `sha256:d1b22313b6cd591efc090613821543791b51ed41282f3208722ecc788445adc6` |

### Pre-upgrade recovery point

The production backup directory was:

`/var/backups/myway/pre-upgrade-4c1ae7b-20261130T143414Z/database-backup/myway-20261130T143423Z-9a85658b76d34e038a46afd2b1c146a2`

The archive measured **50,058 bytes**. Directory mode was `0700` and file
mode was `0600`. Independent SHA-256 verification, the isolated
transactional restore, and temporary container cleanup all passed.

The original HBA was preserved on the host and inside the persistent database
volume. Its SHA-256 was:

`af0fdb739b67d1a552cd82c19311b813e753d4f651a61e6b563f48b55dca5e74`

A production environment backup was retained with mode `0600`.

### HBA cutover

The candidate passfile helper worked with production credentials before cutover.
Atomic replacement and reload both passed. The replacement was owned by
`postgres:postgres` with mode `0600`. PostgreSQL parsed four rules, with
zero parse errors and zero trust rules. Configuration load time was
**2026-11-30 14:56:39 UTC**. The same authenticated administrator session
(backend PID `393890`) remained connected throughout cutover.

Hardened HBA SHA-256:

`0132608758601bd56e080f9e5f4450a93bdb90d8001d73d0c1c04d9e8a0a104e`

Each of the four endpoints passed valid authentication, passwordless rejection,
incorrect-password rejection, and physical replication rejection.
**Pre-recreation authentication: 16/16 passed.**

### PostgreSQL container recreation

API and Caddy stopped gracefully with exit code 0. PostgreSQL was recreated
on **2026-11-30 at 15:09:44 UTC**.

| Container | ID |
| --- | --- |
| Previous PostgreSQL | `5466e514ef580e6d2a4083e3e720f3140e5e19334faf4b894383e4fc01eef276` |
| New PostgreSQL | `b3b02bd38053620baf9e3f6f83e728f79b6bb24d7dd4e86381a40081510d8b51` |

PostgreSQL detected the existing database directory and skipped initialization.
It started with the new release bind mounts on the same persistent volume,
`myway-prod_postgres_data`, whose creation timestamp was still
**2026-11-28 19:46:27 UTC**. The database port remained unpublished.
The hardened HBA checksum, permissions, and policy matched their
pre-recreation values.

**Post-recreation authentication: 16/16 passed. Combined production
administrator authentication: 32/32 passed.**

### Data and ACL preservation

| Table | Row count before and after recreation |
| --- | ---: |
| `alembic_version` | 1 |
| `auth_action_tokens` | 2 |
| `auth_rate_limits` | 15 |
| `auth_sessions` | 5 |
| `edges` | 2 |
| `edge_types` | 11 |
| `entitlement_grants` | 0 |
| `layout_annotations` | 0 |
| `layout_node_positions` | 3 |
| `layouts` | 1 |
| `nodes` | 3 |
| `node_types` | 8 |
| `users` | 1 |

All 13 row counts matched. This establishes row-count preservation. A
complete row-by-row content comparison was not supplied.

### Post-recreation ACL verification — PASS

- All three database role attributes matched the accepted baseline. All 13
  application tables and all nine sequences remained owned by `myway_migrate`.
- All 13 runtime table privilege sets matched the CP4.1.4 contract.
  Column-level UPDATE on `entitlement_grants` was limited to `revoked_at`.
- Runtime USAGE was granted on exactly six sequences:
  - `auth_action_tokens_id_seq`
  - `auth_sessions_id_seq`
  - `edges_id_seq`
  - `layouts_id_seq`
  - `nodes_id_seq`
  - `users_id_seq`
- Runtime had no privileges on the remaining three sequences and no SELECT
  or UPDATE privileges on any sequence. There were zero default ACL entries.
- Runtime database CONNECT and public schema USAGE were both true. Database
  CREATE and public schema CREATE were both false.

### Post-recreation migration and runtime authentication — PASS

`alembic current` returned `a24b01e4b901 (head)`, and `alembic check` reported
`No new upgrade operations detected.` A fresh connection authenticated as
`myway_runtime`. No migrations were executed.

### Application activation — PASS

API and Caddy started successfully on release
`4c1ae7b6ac498e7fd71ed97bb76197350909e166`. PostgreSQL container identity
was unchanged during application startup. Production health returned
`{"status":"ok","environment":"production","database":"ok"}`.
Registration and public access remained disabled.

### Post-upgrade authenticated backup and restore — PASS

The backup directory was
`/var/backups/myway/post-upgrade-4c1ae7b-20261130T152725Z/database-backup/myway-20261130T152731Z-359bb20dd5704c66a3b80f52350f5a9f`.

The archive measured **50,058 bytes**. Directory mode was `0700` and file
mode was `0600`. SHA-256 verification, authenticated backup under the
SCRAM-only production HBA, and isolated transactional restore all passed.
The isolated PostgreSQL container was removed, and the post-restore
production health check passed.

### Operator CLI — PASS

`python -m app.commands.auth list-entitlements 2` succeeded and returned
an empty grants list.

### Manual functional acceptance — 10/10 PASS

The product owner confirmed all ten scenarios.

1. Login.
2. Existing graph loading.
3. Node creation, editing and deletion.
4. Edge creation, editing and deletion.
5. Node positioning, Save and reload.
6. Annotation creation, editing and deletion.
7. Layout creation and switching.
8. JSON Export.
9. Logout and subsequent Login.
10. Restore / Replace from a verified JSON snapshot.

Production rollback was prepared and did not need to be invoked.
