# Stage 24 — CP4.5.5.0 · Administrative Account Provisioning

Implementation baseline: `4746831c56b3536c20586aade9ef6381445c8a71`.
Deployed baseline: `22a54260eba7b4a570be84b55bd1be7de52fa7a6`.
Expected Alembic head: `a24b01e4b901`. **Completed — Production Accepted on 2026-12-04.**

## Operator procedure

After separate production deployment and account-creation approval, verify
that the target is the intended production API and registration is disabled.
Choose a unique, controlled mailbox for each synthetic acceptance account.
Run the command with existing operator access to the Compose API container:

```sh
prod exec -T api python -m app.commands.auth invite --email <email>
```

The direct command is `python -m app.commands.auth invite --email <email>`.
Only supply the intended recipient email. Keep operator shell history and
session transcripts appropriately protected since the email is an argument.
The CLI outputs JSON with the operation, creation state and outcome. It adds
a user ID when creation is confirmed. The recipient chooses a 15–128 character
password using the existing verification email link. An unactivated account
cannot sign in. The initial display name is the neutral label `My Way user`.
The account starts on Free with an empty workspace and no grant. The usual
first Save creates the initial layout. Public registration remains disabled.

| Exit | Outcome | Operator action |
| ---: | --- | --- |
| 0 | `email_submitted`, `created: true`, user ID | The configured mail transport accepted the submission. In production this means SMTP acceptance. In development the file sink can produce the same outcome. SMTP acceptance does not establish inbox delivery. |
| 2 | `invalid_email`, `created: false` | Correct the address. CLI usage errors also exit 2. |
| 3 | `account_conflict`, `created: false` | Confirm the intended address. Existing accounts and tokens remain intact. For an eligible pending account, use the verification resend flow. |
| 4 | `database_error`, `created: null` | Restore database health and verify the account by normalized email before retrying. If it exists and remains eligible and pending, use verification resend. If it is absent, retry the invitation. Email submission was skipped even if the database committed before acknowledgement was lost. |
| 5 | `email_unconfirmed`, `created: true`, user ID | The pending account and token remain valid. Check delivery and use the existing verification resend flow if needed. |

Resend is available on the public verification flow for an eligible pending
account. It uses the existing rate limits and rotates its own verification
token. An invite retry returns a conflict and leaves the original token in
place. Use synthetic graph data for acceptance.

## Service and privacy boundary

`app.services.account_provisioning.invite_account` takes a session factory
and email, returns a structured result, and raises domain errors for invalid
input, conflicts and database failures. A future authorized Admin API can call
the service directly. The CLI translates outcomes into JSON and exit codes.

The service reuses the existing email rules and checks account identity before
an insert protected by PostgreSQL unique constraints. Concurrent invitations
can create at most one account. It inserts the pending account and digest-only
verification token in one transaction, then submits mail after commit. The
legacy user repository helper commits the user separately, so this service
owns the shared transaction. A transaction failure rolls back the pending
writes. An uncertain commit result
is explicitly distinguished from confirmed creation. The mail helper returns
a submission result while existing verification, reset and bootstrap callers
retain their previous behavior. No passwords, tokens, URL, connection secrets
or recipient email appear in the invitation result or sanitized mail error log.

The service reads account identity and writes only pending account and auth
token records. It grants no workspace access or ability to impersonate an
account. The shared `myway_runtime` role retains the workspace permissions
required by the ordinary API. A restricted administrative role, RBAC, Admin
API and durable audit trail remain future work. This checkpoint adds no
migration, ACL, HBA or infrastructure configuration changes.

## Acceptance mapping

| Criteria | Coverage |
| --- | --- |
| INV-01–02, 04–06, 13 | `test_invitation_initial_state_and_cli` |
| INV-03, 11 | `test_invalid_input_and_database_failure`, `test_commit_acknowledgement_loss` and `test_unrelated_primary_key_collision` |
| INV-07–09 | `test_duplicate_preserves_account_and_related_rows` across five account states |
| INV-10 | `test_concurrent_invites` synchronizes both prechecks before insertion |
| INV-12, 25 | `deploy/smoke/run.sh` and `check.py invitation` use the real CLI, restricted runtime role, SCRAM, and local STARTTLS mail sink |
| INV-14–19, 21–22 | `test_email_failure_resend_and_activation`, CLI output checks and smoke activation |
| INV-20 | `test_expired_invitation` |
| INV-23–24 | Existing `tests/test_auth_lifecycle.py` and full backend suite |

The invitation phase keeps registration disabled and verifies the gate over
HTTPS after activation. The existing public registration regression still
uses its original temporary registration toggle in the disposable smoke
stack. All account fixtures and SMTP deliveries are synthetic.

## Code review corrections

- **CR-01.** The actual `invite` parser uses fixed sanitized diagnostics and
  exits 2 on malformed arguments. It keeps usage guidance without echoing
  argument values. Unrelated commands retain their parser behavior. The
  subprocess tests cover extra positional arguments and flags, missing
  email and value, synthetic URL and secret, and invalid email.
- **CR-02.** Rollout and rollback use one coherent application release tag
  for API and Caddy. The API-only mixed-release procedure is superseded.
- **CR-03.** Exit 0 means successful submission to the configured transport.
  Production SMTP acceptance and development file-sink submission share
  the same outcome.

The transaction tests include a deterministic post-commit exception, rather
than a real network fault, and an unrelated PostgreSQL primary-key collision.
The duplicate tests snapshot existing node properties and a layout together
with the account, tokens, sessions and grants.

## Verification results

- Focused provisioning and parser tests after corrections: 19 passed,
  including seven CLI subprocess cases.
- Full backend suite after corrections: 212 passed.
- Production Compose clean-volume smoke: passed. The ACL matrix and 22
  permission-denial checks passed. SCRAM authentication checks passed. The
  real CLI submitted to the isolated STARTTLS SMTP sink, and HTTPS
  verification, login, Free plan, empty workspace and registration gating
  passed.
- Frontend inputs were unchanged by these corrections. Prior checkpoint
  verification on macOS Node 24: 302 passed. Pinned Linux Node suite: 301 passed,
  with only the known `applicationMenu.test.ts:105` failure. TypeScript and
  Vite build passed. Lint exited 0 with the existing 14 warnings.
- Alembic reported one head, `a24b01e4b901`. No migration was introduced.
- `git diff --check` and new-file whitespace checks passed.

## Rollout and rollback

Follow the existing release-lock, backup and recovery-point, archive
verification, candidate build and preflight procedures after separate
approval. Keep the public origin and registration settings unchanged.
Build the new backend image. Verify that the Caddyfile, entrypoint, frontend
Dockerfile and all frontend build inputs match the previously accepted
release. Reuse the accepted edge image under the candidate tag and verify its
image ID. If the inputs cannot be established as unchanged, build and
validate a candidate edge image. Both images must use the same
`MYWAY_RELEASE` tag. Validate candidate Compose and Caddy before activation.

Keep the current PostgreSQL container, volume, release-specific bind mounts
and HBA unchanged. Keep both Caddy volumes, including certificate storage.
Preserve the active public HTTPS profile, disabled registration and
HSTS `max-age=300`. Do not execute a migration. Under the release lock,
activate both application services with:

```sh
prod up -d --wait --no-deps --no-build api caddy
```

Coordinated recreation can cause a short service interruption. Verify active
image tags, HTTPS health and authentication, registration denial, Caddy
volumes, and PostgreSQL identity, mounts, volume and HBA checksum. Record
public TLS behavior during the separately approved production acceptance.

Retain the previous release, application image tags and protected compatible
environment. Rollback restores those settings under the lock and recreates
both application services with the same flags. Already committed invitations
remain valid and the prior release supports their verification and resend
routes. No schema downgrade or database restore is required. Actual
production invitations require separate approval.

### Isolated rollout and rollback results

The local Compose drill established a healthy baseline application over a
populated synthetic database before switching to the candidate. Both release
tags used the same locally built edge image ID after comparing the Caddyfile,
entrypoint, edge Dockerfile and frontend input tree against the deployed
release. Candidate Compose and isolated Caddy validation passed. API and
Caddy were recreated together with matching release tags in both directions.
Neither transition invoked migrations.

Both Caddy mount snapshots matched. PostgreSQL container ID, creation and
start timestamps, volume identity, mounts and HBA checksum matched the
baseline after rollout and rollback. Synthetic nodes, edges, layouts,
positions and annotations matched after both transitions. Trusted local HTTPS
health, login and the disabled registration gate passed at each stage.
The candidate CLI delivered two invitations to the isolated STARTTLS sink.
One activated and logged in on the candidate. The second remained pending
through rollback, then used resend, activation and login on the prior
backend. The production-equivalent smoke also passed its isolated
backup and restore gate.

The transition used the smoke profile and a local CA. Separate smoke probes
validated the public profile with local certificates. Live ACME issuance,
renewal and actual production certificate preservation remain outside this
verification.

## Production acceptance and closure

The operator supplied production command outputs and manual acceptance results.
**D1–D9 completed successfully on 2026-12-04.**

| Release evidence | Value |
| --- | --- |
| Previous production release | `22a54260eba7b4a570be84b55bd1be7de52fa7a6` |
| New active production release | `5180368da6cb815d9cc5ca8dda1db9054c25b2af` |
| Implementation commit message | Add operator account invitations for closed registration |
| Alembic head | `a24b01e4b901` |

The release introduced no migration and the rollout executed none.

### Recovery point and candidate preparation

The recovery directory was
`/var/backups/myway/pre-invite-release-20261204T173429Z`. The database archive
directory was `myway-20261204T173840Z-87d57a3801484c9fb4f6258208126be9` and
the archive size was 53,239 bytes. The recovery directory and files were
protected, and the previous production environment was preserved.
Independent SHA-256 verification and an isolated single-transaction restore
passed. The temporary PostgreSQL container was removed. Production
PostgreSQL identity remained unchanged. Application services kept running
during backup, and the backup remains local to the VPS.

The Git archive was transferred and its SHA-256 verified. The candidate
release directory was created. Production Compose configuration and edge
build inputs were unchanged. The candidate environment differed only in
`MYWAY_RELEASE`. Candidate Compose validation and Caddy preflight passed.
An initial network-isolated CLI help probe failed because required database
settings were missing. The repeated probe with synthetic settings succeeded
without a code correction.

| Image | ID |
| --- | --- |
| Previous backend | `sha256:b46794a5523de64d769612f7f8edde21a7e5925faeb17f64361e789e52a58a67` |
| New backend | `sha256:6437ce4e12a4712de969637d3283d8c4eb5ff9b0e7910d925b4e5a4a3ca15c24` |
| Edge reused under both release tags | `sha256:b85fa5e6c8e248bedab61fb603656272c75ef155137d5a95d2a6905f5769ff77` |

### Activation and infrastructure continuity

API and Caddy were stopped before switching the production configuration and
release symlink. Both application containers were recreated under one release
tag using:

```sh
prod up -d --no-deps --no-build --pull never --force-recreate --wait --wait-timeout 120 api caddy
```

Application startup completed in **7.4 seconds**, measured for startup only.

| Container | ID |
| --- | --- |
| New API | `95e6852b35fc8603c3ec1a10fce9314899abfa316bf8e800874076568dfcbc16` |
| New Caddy | `78edbe2bbcf7acb35b1cb8c32e99403d989a1f8c442eb71a1867f522b5c7919b` |
| Preserved PostgreSQL | `b3b02bd38053620baf9e3f6f83e728f79b6bb24d7dd4e86381a40081510d8b51` |

Before/after comparisons confirmed unchanged PostgreSQL container identity,
startup timestamp, volume, mounts and HBA checksum. Caddy mounts and both
public TLS certificate fingerprints also matched. Retain release directory
`4c1ae7b` because the running PostgreSQL container still uses its bind mounts.

| Public hostname | Preserved certificate fingerprint |
| --- | --- |
| `mywaygraph.com` | `20:87:7B:DC:50:1C:F7:D5:FC:99:73:51:6D:AC:5A:F8:BC:25:EF:BB:3A:43:E9:BE:12:17:3E:23:3D:2A:F9:F0` |
| `www.mywaygraph.com` | `04:EA:93:F0:51:ED:DD:E4:D4:84:D9:72:15:F1:D7:1D:D5:8B:6A:CB:D9:4C:93:7F:9B:B4:23:89:47:5A:33:FE` |

Public HTTPS health passed. Running settings were
`PUBLIC_ORIGIN=https://mywaygraph.com`, `REGISTRATION_ENABLED=false` and
`MYWAY_HSTS_MAX_AGE=300`.

### Manual acceptance

| Phase | Result | Passed scenarios |
| --- | --- | --- |
| D8 — Post-deployment regression | **8/8 PASS** | REG-01 existing session, REG-02 workspace integrity, REG-03 layouts and annotations, REG-04 reload, REG-05 logout, REG-06 login, REG-07 registration restriction, REG-08 Account Settings |
| D9.1 — Test A invitation | **10/10 PASS** | INV-P01 CLI invitation, INV-P02 email delivery, INV-P03 sender identity, INV-P04 activation URL, INV-P05 activation, INV-P06 login, INV-P07 empty workspace, INV-P08 default entitlement, INV-P09 registration restriction, INV-P10 token reuse prevention |
| D9.2 — Duplicate protection | **5/5 PASS** | DUP-01 exit code 3, DUP-02 no new invitation email observed, DUP-03 existing session preserved, DUP-04 existing password works, DUP-05 Free plan preserved |
| D9.3 — Test B invitation | **7/7 PASS** | TEST-B-01 CLI exit code 0, TEST-B-02 email delivery, TEST-B-03 activation, TEST-B-04 login, TEST-B-05 empty workspace, TEST-B-06 default Free plan, TEST-B-07 independent browser sessions |

**Total production manual acceptance was 30/30 PASS.** Both test accounts
are retained for CP4.5.5–CP4.5.7.

### Architecture and remaining limitations

The independent provisioning service remains reusable by a future Admin
API. The CLI serves operator provisioning. The future Admin Panel remains
separate work, and administrative access to personal user workspaces remains
excluded.

- Rollback was verified in isolation. Production rollback was unnecessary.
- Commit acknowledgement loss was verified through fault injection.
- SMTP failure and concurrent invitations remain covered by local tests.
  Neither failure scenario was deliberately induced in production.
- PostgreSQL continuity checks establish infrastructure identity.
  Byte-for-byte data equality was outside those checks.
- Public TLS renewal remains to be verified. Off-host backup remains in CP5.
- The known Linux frontend test failure and existing lint warnings remain
  baseline issues.
- SMTP IP allowlist verification remains outstanding. Server-side session
  token replay verification is planned for CP4.5.7.

**CP4.5.5.0 is closed as production accepted. CP4.5.5 Data Portability is
unblocked.**

## Implementation file inventory

- `app/commands/auth.py`
- `app/core/mail.py`
- `app/services/account_provisioning.py`
- `deploy/smoke/check.py`
- `deploy/smoke/run.sh`
- `docs/stage-19.md`
- `docs/stage-24-cp4-5-5-0-account-provisioning.md`
- `tests/test_account_provisioning.py`
