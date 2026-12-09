# Stage 24 — CP4.5.7.4 Database Tenant Integrity Audit

**Verdict: PASS for the accepted Database Tenant Integrity scope.** All 663 mandatory live cases were accepted. Evidence preservation and isolated-environment cleanup passed. This verdict covers the audited release and test matrix. Stage 24-wide readiness and production changes require separate acceptance.

| Baseline | Verified identity |
|---|---|
| Audited application release | `5180368da6cb815d9cc5ca8dda1db9054c25b2af` |
| Alembic head | `a24b01e4b901` |
| Database under test | PostgreSQL 17.12 on isolated Linux amd64 |
| Repository before this documentation commit | `29395822f5f007a87203c89a68cfeecd4dfcea1d` |

## Evidence scope and governing contract

The audit followed the accepted Revision 3 specification, its final independent approval, Clarification Addendum 01 for BND01, and the addendum’s independent approval. The production D8 checkpoint captured read-only catalog and authenticated runtime session evidence. The isolated environment used synthetic fixtures, an original migration-built builder and a disposable schema-only restored target. Behavioral SQL ran on the target under independently authenticated runtime and migrator sessions as the case required. The builder remained available for read-only preservation checks. No production dump or application data was transferred into the isolated environment. This documentation checkpoint did not run database tests.

Related repository records cover [functional acceptance](stage-24-cp4-5-functional-acceptance.md), [API authorization](stage-24-cp4-5-7-2-api-authorization.md), [session invalidation](stage-24-cp4-5-7-3-session-invalidation.md), [database ACLs](stage-24-cp4-1-4-database-acl.md), [database authentication](stage-24-cp4-1-5-database-authentication.md), and the [deployment runbook](stage-24-checkpoint-2-runbook.md). These describe different acceptance scopes.

## Static and catalog acceptance

The source review verified **18 linear Alembic migrations** ending at `a24b01e4b901`. The retained D8 comparison accepted 26 projections from 25 report sections with zero mandatory mismatches or inconclusive projections.

| Catalog item | Verified count |
|---|---:|
| Ordinary application-scope tables, including Alembic metadata | 13 |
| Sequences | 9 |
| Columns | 93 |
| NOT NULL columns | 73 |
| Named constraints, including 12 CHECK constraints and 13 foreign keys | 49 |
| Indexes | 38 |
| RI trigger semantic slots, four per foreign key | 52 |
| Effective runtime table, column and sequence privilege outcomes | 503 (104 + 372 + 27) |
| Expanded direct-grant rows, with PUBLIC represented explicitly | 185 |

The catalog gate checked database, schema and object ownership, role attributes and membership paths, direct and effective privileges, default ACLs, PUBLIC and grant options, index readiness, and origin firing of the expected RI triggers. The migrator owns the application schema and relations. The runtime role is a non-superuser with a restricted object and column grant contract. The separately authenticated production runtime session reported `session_replication_role=origin` and `row_security=on`, and the runtime role lacked permission to set the replication role. Application RLS was absent. The HBA evidence describes parsed rules and cannot independently establish the last successfully loaded configuration.

The builder and target were also compared for ordinary defaults, sequence ownership dependencies and generation parameters, and resolved CHECK expression details. These supplemental comparisons establish isolated builder-to-target agreement. Production coverage is limited to the metadata captured by D8.

## Isolated environment acceptance

The builder applied the release migration chain. The target received a schema-only restore, a separate Alembic stamp restore, and ACL reconciliation. The semantic catalog gate accepted **45 exact constraint definition matches and four independently reviewed CHECK equivalences**. All live behavioral writing took place after the guarded catalog and authentication gates.

The four equivalences were `ck_annotations_color`, `ck_annotations_kind_fields`, `ck_entitlement_grants_source`, and `ck_users_status`. The comparison required the reviewed PostgreSQL version, resolved operator, function, type and collation identities, and pinned raw-tree fingerprints. Seven reviewed constant-array coercions and eleven cast-display changes were accepted at specified paths, with exact tree equality after those substitutions. The proof included 226 predicate cases per database. Its scope is the four reviewed expressions on PostgreSQL 17.12.

## Live behavioral acceptance

| Checkpoint | Accepted distinct cases | Expected rejections | Expected successes and controls |
|---|---:|---:|---:|
| FK INSERT | 31 | 18 | 13 |
| FK UPDATE, including parent-key probes | 44 | 30 | 14 |
| DELETE / CASCADE / RESTRICT | 11 | 4 | 7 |
| PRIMARY KEY / UNIQUE / NOT NULL / CHECK | 507 | 266 | 241 |
| ACL and architectural boundaries | 70 | 46 | 24 |
| **Total** | **663** | **364** | **299** |

The unit is the stable case ID, including approved companions and compound cases. All mandatory cases resolved. Negatives checked SQLSTATE `23503` for foreign keys, `23505` for primary key and uniqueness, `23502` for NOT NULL, `23514` for CHECK, and `42501` for insufficient privilege. The applicable diagnostic also had to identify the expected constraint, relation and column, or intended privilege operation and object. Only the explicitly declared diagnostic alternatives were accepted where constraints overlapped. The whole keyed state, expected changed keys and counts, and rollback preservation were checked. The overlapping edge key test does not independently distinguish `uq_edges_user_id_id` from `edges_pkey`. Independent enforcement of `uq_edges_user_id_id` remains **catalog-only**.

The FK INSERT fixture-observer stop occurred before a case verdict. The corrected run accepted all 31 cases. The key and CHECK checkpoint retained 400 accepted historical verdicts and one failed positive companion caused by integral coordinate representation. Recovery accepted 107 cases, including that companion, yielding 507 distinct PASS verdicts across 508 attempts. The initial ACL and boundary attempt remained INCONCLUSIVE before live execution because BND01 lacked exact fixture operands. The accepted addendum resolved the scope and the resumed run accepted all 70 cases. Offline and mocked checks, diagnostic runs, and stopped attempts are excluded from accepted live counts.

### Referential integrity

All foreign keys were validated, non-deferrable and `ON UPDATE NO ACTION`. The five tenant-scoped composite keys are marked below.

| Foreign key | Child columns → parent columns | ON DELETE |
|---|---|---|
| `auth_action_tokens_user_id_fkey` | `auth_action_tokens(user_id)` → `users(id)` | CASCADE |
| `auth_sessions_user_id_fkey` | `auth_sessions(user_id)` → `users(id)` | CASCADE |
| `edges_edge_type_id_fkey` | `edges(edge_type_id)` → `edge_types(id)` | RESTRICT |
| `edges_user_id_fkey` | `edges(user_id)` → `users(id)` | CASCADE |
| `fk_edges_source_node_owner` (composite) | `edges(user_id, source_node_id)` → `nodes(user_id, id)` | RESTRICT |
| `fk_edges_target_node_owner` (composite) | `edges(user_id, target_node_id)` → `nodes(user_id, id)` | RESTRICT |
| `entitlement_grants_user_id_fkey` | `entitlement_grants(user_id)` → `users(id)` | CASCADE |
| `fk_layout_annotations_owner` (composite) | `layout_annotations(user_id, layout_id)` → `layouts(user_id, id)` | CASCADE |
| `fk_layout_positions_layout_owner` (composite) | `layout_node_positions(user_id, layout_id)` → `layouts(user_id, id)` | CASCADE |
| `fk_layout_positions_node_owner` (composite) | `layout_node_positions(user_id, node_id)` → `nodes(user_id, id)` | CASCADE |
| `layouts_user_id_fkey` | `layouts(user_id)` → `users(id)` | CASCADE |
| `nodes_node_type_id_fkey` | `nodes(node_type_id)` → `node_types(id)` | RESTRICT |
| `nodes_user_id_fkey` | `nodes(user_id)` → `users(id)` | CASCADE |

The INSERT and UPDATE cases accepted valid references and rejected approved absent-parent and cross-owner references. Parent-key UPDATE rejected the isolated incoming dependencies and accepted the unreferenced-parent control. An edge-only user-key dependency cannot be independently isolated from the user’s endpoint nodes. The delete matrix exercised the nine CASCADE and four RESTRICT relationships. DEL08 verified that a bare DELETE of one graph-bearing synthetic user removed the exact expected descendants on PostgreSQL 17.12 with the accepted RI trigger configuration. DEL09 independently verified the two-step deletion of the exact edge set followed by the user. Both preserved unrelated tenant rows, shared dictionaries and rate buckets. DEL08 applies to the tested graph, triggers and firing mode. The application’s [explicit account purge order](../app/commands/account_deletion.py) remains the relevant source behavior.

### Privilege and application boundaries

The runtime cases verified protected catalog and Alembic writes, position and annotation write restrictions, grant column restrictions, identity and sequence privileges, schema CREATE and TRUNCATE denials, replication-role denial, and inability to assume the migrator or administrator roles. The five composite foreign keys enforce referential ownership consistency. Object and column grants limit the tested classes of operations.

The shared runtime role does not enforce row-level tenant isolation. In BND01, one authenticated runtime session selected two approved synthetic node identities, one for each tenant, and returned exactly the two expected node and owner pairs. The other boundary cases accepted coherent ownership transfers, a self-loop and a separate cycle, clearing the only default layout, and SQL-valid writes above the Free quotas. These outcomes match the approved contract. Application authorization and business rules remain critical for visibility, mutation permissions, graph semantics, default behavior, and plan limits. Changes to role design, RLS policy, deployment and connection architecture, or application authorization require reassessment. The audit does not establish immunity from arbitrary defects or compromised credentials.

## Sequence accounting and final state

Values below are `(last_value, is_called)`. Setup and teardown observations are separate from the behavioral ledger totals.

| Sequence | Builder final | Target initial | Target final |
|---|---|---|---|
| `users_id_seq` | `(1,true)` | `(1,false)` | `(1,true)` |
| `nodes_id_seq` | `(1,false)` | `(1,false)` | `(1,true)` |
| `edges_id_seq` | `(1,false)` | `(1,false)` | `(1,true)` |
| `layouts_id_seq` | `(1,false)` | `(1,false)` | `(1,true)` |
| `auth_sessions_id_seq` | `(1,false)` | `(1,false)` | `(1,true)` |
| `auth_action_tokens_id_seq` | `(1,false)` | `(1,false)` | `(1,true)` |
| `entitlement_grants_id_seq` | `(1,false)` | `(1,false)` | `(1,true)` |
| `node_types_id_seq` | `(8,true)` | `(1,false)` | `(1,false)` |
| `edge_types_id_seq` | `(11,true)` | `(1,false)` | `(1,false)` |

Six runtime-authorized direct generations and one grant identity generation were the only expected target sequence changes. The ACL ledger matched all 184 snapshots and 1,656 sequence-state entries. The five behavioral reports record 792, 1,062, 414, 11,493, and 1,656 observed sequence-state entries respectively, totaling **15,417 entries across 1,713 nine-sequence snapshots**. The key and CHECK total includes the reached historical and recovery observations, omitting 2,439 unreached historical ledger entries. There was zero unexpected sequence movement and no reset. Fresh read-only observations confirmed the final states independently of the behavioral runner.

The builder retained the accepted stamp, eight node types, eleven edge types, and no other application rows. The target retained one accepted stamp row and twelve empty application tables, with thirteen zero-result FK anti-joins. Both matched the accepted catalog and ACL baseline after fresh authentication for all three roles. Neither had unexpected client sessions or open transactions.

## Evidence preservation and controlled cleanup

The durable bundle passed verification before teardown. The exact inventoried target, builder and exclusively run-owned runner image were removed. No volumes or networks were removed. Final Docker inventory matched the original E1 inventory by exact rows and hashes, including all seven containers, 101 image reference rows, 67 volumes and seven networks. The original PostgreSQL image and unrelated resources were preserved. Four secret-bearing private settings files were excluded from durable storage and removed after teardown. The original temporary staging tree and its remaining nonsecret material were inventoried and retained. At audit closure Git matched the documentation baseline and preserved the four pre-existing untracked files.

## Audit tooling lessons and deferred work

These are audit tooling findings. The corrected gates and recovery runs retained original evidence and distinguished observer failures from observed database behavior.

- Parse PostgreSQL internal `"char"` catalog fields explicitly, and use structured, NULL-preserving observations. Qualify whole-row aliases to avoid interpreting a column as a row. Compare typed expected values through the verified PostgreSQL column contract, including integral JSON numbers derived from floating-point fields.
- Compare catalog identities using stable semantic keys and deterministic ordering. Database-local OIDs do not provide comparable order across independently built databases.
- Bind credentials explicitly to role and endpoint. Verify session and current identity independently, with no privileged credential fallback. Verify the launcher’s actual network namespace and attributed listeners before authentication.
- Write immutable evidence with one owner per artifact. Record complete keyed mismatch diagnostics, preserve failed observations, and use the real persistence path in mocked orchestration checks.
- Reconcile committed revisions, sequence effects, fixture lifecycle and resource identities after interruption. Resume from the last verified boundary. Compare structured JSON by value where formatting may differ, and verify Docker state independently of human-readable command output.

**Deferred backlog — Audit Tooling Consolidation.** Consolidate the reviewed catalog collectors, typed expectation and semantic comparison helpers, explicit role/endpoint and namespace guards, sequence ledger, immutable evidence writer, lifecycle reconciliation and regression fixtures into reusable audit tooling. Preserve the fail-closed checks and original evidence. Implementation is deferred and does not block this acceptance.

## External evidence references

The following private local-only locations are external to the repository. Artifact paths in the table are relative to the behavioral evidence bundle, not this document.

| Bundle | Private local directory | SHA-256 of `SHA256SUMS` |
|---|---|---|
| Behavioral acceptance, 4,392 files including manifest, 130,850,438 bytes | `~/myway-audit-evidence/2026-12-09-cp45743-behavioral-88me8kh0/` | `8a0cbec207f144a982a16e51c49c13e224f3581b747647d082efa5c032bf8a52` |
| Production D8 | `~/myway-audit-evidence/2026-12-07-cp4574/` | `9111646e7ba0b2bf3ecb99b72b457fe970ccbae143b3499c20915eb5f8f8f098` |

| Evidence | Behavioral bundle artifacts |
|---|---|
| Governing contract and independent reviews | `evidence/fk-insert/governing-revision-3.txt`, `evidence/fk-insert/final-independent-review.md`, `evidence/acl-boundary-recovery/clarification-addendum-01.txt`, `evidence/acl-boundary-recovery/clarification-independent-review.txt` |
| Catalog and scoped CHECK acceptance | `evidence/e3-4/comparison-results.json`, `evidence/e6-1-3/d8-comparison.json`, `evidence/e6-1-3/foreign-keys.json`, `evidence/e5-2-2/proposed-equivalence-rule.json`, `evidence/e5-2-3/approval-and-conditions.txt` |
| Individual live verdicts | `evidence/fk-insert-recovery/case-verdict-summary.json`, `evidence/fk-update/case-verdicts.json`, `evidence/fk-delete/case-verdicts.json`, `evidence/key-check-recovery/combined-507-verdicts.json`, `evidence/acl-boundary-live/case-verdict-index.json` |
| Behavioral sequence ledger and final independent observations | `evidence/acl-boundary-live/sequence-ledger.json`, `evidence/final-cleanup/builder-final-structured.json`, `evidence/final-cleanup/target-final-structured.json`, `evidence/final-cleanup/target-final-fk-anti-joins.json` |
| Retention, reconciliation and controlled teardown | `FINAL-ACCEPTANCE.md`, `staging-classification.json`, `preservation-receipt.json`, `evidence/final-cleanup/behavioral-reconciliation.json`, `evidence/final-cleanup/cleanup-inventory.json`, `post-teardown/final-resource-reconciliation.json`, `post-teardown/remaining-temporary-storage.json` |
