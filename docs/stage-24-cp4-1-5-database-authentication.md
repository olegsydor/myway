# Stage 24 · CP4.1.5 · Production database authentication

Baseline `3a10aeb493cb0cc7b154f16679567c075ec0c0bb`. Current deployed
release `05539d21e0b28c806f759dc30b27cdf85e4c2772`. PostgreSQL 17.12 and Alembic
`a24b01e4b901`. This is the local implementation and proposed rollout.
The [CP4.1.4 ACL contract](stage-24-cp4-1-4-database-acl.md) still applies.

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

Production cutover and production replication inventory are pending approval.
The existing password verifiers and role boundaries were kept. The password-file
helper supports colons and backslashes and rejects CR/LF fields, which cannot
be represented safely in this passfile format. A force-killed client can leave
a protected temporary file until the container is removed, so use graceful
shutdown or remove the container before disposing of the test environment.

Proposed commit scope is the twelve files in the inventory above. No migrations,
ACL contract changes, application API changes, or frontend changes are included.

```text
Require SCRAM for production PostgreSQL connections
```
