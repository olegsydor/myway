# CP5 · B2 production storage

2026-12-21 13:26:46 UTC · Default Governance verified from operator readback.
Web console at creation showed Private, Encryption enabled, Object Lock enabled,
Keep all versions and zero files in EU Central 003 for all three buckets.

| Bucket | ID | Revision | Governance |
|---|---|---|---|
| myway-prod-intraday-01 | a5404e09ca149d8ba6280116 | 2 → 3 | 7 days |
| myway-prod-daily-01 | 6580ae49ca149d8ba6280116 | 2 → 3 | 30 days |
| myway-prod-weekly-01 | 3560de29ca149d8ba6280116 | 2 → 3 | 90 days |

The operator reported all three defaults unset before the guarded updates.
No lifecycle change or object upload in this step. The sandbox is excluded.
Still open: per-version verification,
cleanup after retention, independent read access and the real restore.

## Operator provisioning

On the Mac run python3 -IB scripts/cp5_producers.py --create from this checkout.
The script requests a separate key for each bucket limited to postgres/ and
writeFiles, readFiles, readFileRetentions. No automatic expiration is requested
for these scheduled jobs. Protect and rotate the keys independently of age.
A new key is verified using its own authorization response. Encrypted credentials
remain in MyWay-Operations/stage-24/cp5/cp5.4-producers-01 on the operator Mac.
Only backup.json.age after all three checks is eligible for a later secure
deployment. Never copy the master application key or the age identity to the host.
On a stop, preserve the output directory and reconcile any created key names
in B2 before retry. A partially issued key may need to be revoked if the
one-time secret response was lost. No automatic revocation or duplicate creation.

## 2026-12-21 · Producer authorization verified

The operator reported three successful authorization checks. Local receipt times
13:31:51–13:31:54 UTC match the three bucket names above with key suffix
`-producer`, prefix `postgres/` and precisely readFileRetentions, readFiles,
writeFiles. None has deleteFiles, bypassGovernance or administrative rights.
The receipt digest matches the encrypted configuration (860 bytes, mode 0600),
SHA-256 `ce5e54c52bc24249aabab3b1f4891b7c5aef276551efd253f583b9828b483679`.
No credentials were decrypted during receipt review. The configuration has
not yet been installed. Authorization does not prove a successful versioned
upload, independent retrieval or enforcement of the retention deadline.

## Production inventory · 2026-12-21 13:38:52 UTC

Operator reported x86_64, release 5180368, PG 17.12, clock synchronized,
Python 3.12.3, 381 MiB free on /run and 65 GiB free on root. No previous
backup units, configuration, age or AWS CLI. Alloy active. Unsigned HTTPS
301/403 only demonstrated connectivity. The original 384 MiB space threshold
could never fit /run. Move the encrypted output to the private service state
directory and use a pinned age executable and native B2 HTTPS requests.
The remote checksum is verified by streaming the exact version into SHA-256.
First run and timer activation remain separate.

## First production backup · 2026-12-21 13:44:26 UTC

Operator-reported manual service execution on myway-01 (release 5180368).
Installer verified the hashes, public recipient, producer configuration and
free space. Service reported success and no remaining encrypted staging file.
Timer inactive at the end of this run. The clock records whole seconds.

| Field | Receipt |
|---|---|
| Bucket | myway-prod-intraday-01 |
| Key | `postgres/1797860666-761f3a5ad12c46ffaa6a37588040ffb2.dump.age` |
| File ID | `4_za5404e09ca149d8ba6280116_f10486b77f11f9158_d20261221_m134426_c003_v0312033_t0035_u01797860666632` |
| SHA-256 | `1cd40ab4e910d12574d22c2f44f3797d90eac06f7995dd434b0839b2c294b620` |
| Ciphertext bytes | 63600 |
| Snapshot lower bound (Unix seconds) | 1797860666 |
| Governance until UTC | 2026-12-28T13:44:26.632Z |
| Recipient ID | myway-backup-key-001 |

The Producer downloaded this exact version and verified the digest. This is
not an independent Reader restore. Prefer a recent verified version for the
incident simulation and compute its age at the actual start of the drill.

## Cleanup policy approved 2026-12-21

The operator accepted the B2 daily processing delay beyond the 7/30/90 day
Governance windows, including beyond day 90. Hide current uploads under
postgres/ after 7/30/90 days respectively, delete versions a minimum of
one day after hiding, subject to provider scheduling and locks. No hard
physical deletion deadline is asserted. Only change empty revision-3 rules.
Read back all settings. Do not infer actual expiration from configuration.

## Operator results · 2026-12-21

Lifecycle readback completed at 13:47:39 UTC. All three production bucket
revisions advanced from 3 to 4. Governance stayed at 7/30/90 days. Rules
for postgres/ verified in all three buckets. This proves configuration only.
The operator confirmed service and timer files and the backup program matched
expected digests. Timer enabled, active and persistent, first trigger pending,
next due 16:00 UTC. Last verified snapshot age at activation was 220 seconds.

## Reader and isolated drill preparation

On the Mac, use scripts/cp5_reader.py --create once. It stores a sealed
read-only application key outside the repository for all three production
prefixes. The administrator session is used solely for the name check and
creation. The encrypted first snapshot is checked using a separate Reader
session and the pinned operator receipt, without decryption. Copy reader.json.age
to the recovery kit before relying on offline recovery. For a fresh drill use
a verified receipt from before the simulated incident. Prepare the isolated
images with scripts/cp5-drill-prep.sh. Never bind production network or volumes.

## Independent Reader · 2026-12-21 13:59:31 UTC

The operator confirmed creation and scope verification of myway-prod-recovery-reader-01.
Listing succeeded on all three production prefixes. Exact intraday version retrieval
passed the length, lock deadline and digest checks. Local ciphertext SHA-256 matched
the first production receipt. The encrypted Reader file matched its operator receipt.
The independent drill image built from 5180368 is pinned by ID in cp5_drill.py.
No real account status can be inferred from a restored database alone.

## Operator drill

Run python3 -IB scripts/cp5_drill.py --run in an interactive Mac terminal using
Docker Desktop context desktop-linux. Requires the original sealed identity plus
passphrase A, encrypted Reader and prebuilt images. The selected point is the
first production version above. Time starts after checking local materials and
images, before unlocking the Reader. Record setup and preparation separately.
A fresh independent download is required so the transfer is included in the
measured technical drill. The result includes the age of this specific snapshot.
A source more than 21600 seconds old is explicitly marked outside the RPO.

The restore uses a temporary PostgreSQL cluster with only loopback, no ports
published, and no access to host files. The backend shares its isolated network
namespace. A reference DB is migrated under the release ACL role. No real user
is reopened. Five synthetic identities exercise reactivation, block, deletion
and unknown-state handling. Only synthetic email actions are intercepted.
The local SQL quarantine and the drill do not establish a current independent
register for real users. No automatic cutover. The evidence excludes secrets
and content. On interruption check cleanup using the printed drill ID and
python3 -IB scripts/cp5_drill.py --cleanup. Keep prepared images for recovery.

## Drill 925cee3c6fa99358 · failed, cleanup confirmed

At 2026-12-21 14:05:02 UTC the selected snapshot was 1236 seconds old (target
21600 seconds). Reader access, decryption, PG setup, migrations and pg_restore
completed. The combined schema/ACL guard stopped the run. Cleanup reported true
after 28.96 seconds total. No successful recovery time, API or account result
can be inferred. The guard did not identify which check failed.

Correction for the next run: apply the documented CP4.1.4 recovery path using
--no-owner --no-privileges --role=myway_migrate and the release database_acl
command on myway. Only within the temporary cluster, rename the migrated
reference and temporarily give the restored database the name required by
that command. Restore its drill name before running the API. Compare complete
object definitions against a separately round-tripped schema from the clean
migration chain. CP4.5.7.4 identified four CHECK representation differences
after a PostgreSQL 17.12 round trip. No CHECK definitions are skipped.
Compare expanded database, schema, relation, sequence, column and default ACLs
against the untouched migrated reference. No role changes on production.

## Isolated production restore accepted · 2026-12-21

Operator output and matching local receipt drill-07854ec58b7a59a5.json.
Incident 14:10:30 UTC, exact first intraday version above, independently
retrieved and decrypted on the Mac. Snapshot age 1,564 s against 21,600 s
target. Technical readiness 27.16 s, total 27.52 s including verified cleanup.
The timed run used prepared images and an available operator. It excludes
host provisioning, real account reconciliation and public reopening.

PostgreSQL 17.12 restore, release 5180368 reference schema round trip,
owners, ACL reconciliation and comparison, sequences and tenant invariants
passed. All restored accounts quarantined. Synthetic checks covered revoked
sessions, tokens, old passwords, deletion and dependent data, independently
allowed reactivation with new credentials, graph writes, layout reload and
cross-tenant denial. No real accounts reopened. No repeat drill required.

## Shared CP5/CP6 monitoring accepted · 2026-12-21

Source: myway-cp56-acceptance.md, cp56-20261221, run aa2aae8195004b08939d42792917b536.
Grafana matched production snapshot 1797860666. A controlled stream exercised
Failed, Missing and Stale through the real notification channel without stopping
production backups. Owner inbox received three FIRING and three RESOLVED messages.
Cleanup verified at 14:43:31 UTC and all five rules Normal at 14:46:49 UTC.
Credit this run once to both checkpoints. External detection timing remains
a separate CP6 item. First scheduled backup evidence remains pending for CP5.

## First scheduled production backup accepted · 2026-12-21

The operator ran cp5-scheduled-check.sh. The persistent timer triggered the
16:00 UTC slot (1797868800), result success, phase complete. Snapshot at
16:00:01 UTC and finish at 16:00:02 UTC. Duration 2 s, age 397 s at observation.
The service completed, staging was absent and all seven local metrics agreed
with status.json. The Mac receipt scheduled-1797868801.json matched the output.

| Field | Value |
|---|---|
| Release | 5180368 |
| Bucket | myway-prod-intraday-01 |
| Key | `postgres/1797868801-5951100559c4470ab84a132b70d1ca74.dump.age` |
| Version | `4_za5404e09ca149d8ba6280116_f11631f9ac9633d81_d20261221_m160001_c003_v0312016_t0025_u01797868801734` |
| Ciphertext bytes | 63600 |
| SHA-256 | `57e8b1fc9d091bbfccd93458f213f645c97b6493c376df33f187b4ac33f0a1a8` |
| Governance until UTC | 2026-12-28T16:00:01.734Z |

This closes the scheduled-run item. The restore drill used the earlier
13:44:26 UTC version. See stage-24-cp5-acceptance.md for the final decision.
