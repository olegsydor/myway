# Stage 24 · CP5.3 Encryption and Recovery Kit

2026-12-12 · Owner-approved architecture recorded. Tooling implementation approved. Local synthetic qualification underway. No operational acceptance.

## Authority and scope

Read with the [CP5 architecture, especially §§3–6 and 13](stage-24-cp5-backup-disaster-recovery-spec.md), [baseline scope](stage-24-cp5-1-baseline-review-spec.md), [accepted baseline and gap register](stage-24-cp5-1-baseline-review-report.md) and [CP4 closure](stage-24-cp4-6-domain-https-closure.md). Restricted prelaunch continues. CP6 monitoring and CP7 readiness remain separate.

The owner's current assignment updates the earlier pending CP5.2 status. CP5.2 is in progress with CP5.2.6 observing a 120-hour lifecycle. No separate CP5.2 record was found in this checkout. No inference about elapsed time, capabilities or results. Independent design and synthetic work can proceed in parallel under their own approvals. Do not access Backblaze or reuse or change observation fixtures, credentials, configuration, timers or evidence.

- Parent “two copies” and C03 describe two access paths. The approved refinement requires three successful custody tests across those paths, MFA-protected Bitwarden plus two independent encrypted USB copies. A simulated vault or two directories cannot qualify.
- G05 still blocks storage-dependent G06 acceptance. G06 also needs CP5.4 trusted origin, release dependencies and protected staging. C01 requires integrated encrypted-only remote evidence, C02 production inspection, C03 all custody tests and C04 rotation with historical recovery. Local tests alone close none.
- Preserve G01–G12 and CP5-F01 as open with original owners, severity and gates. G01–04 constrain bundle contents and release availability. G07–08 cover scheduling and independent status. G09 requires separate privilege-preserving restore alongside Stage 20 diagnostics. G10 Security Reconciliation design precedes CP5.4 implementation, with implementation separately gated at CP5.7. G11–12 require clean-host exercise and cutover evidence. Verify account maintenance before launch.
- Preserve four-hour UTC cadence, six-hour RPO from snapshot and four-hour end-to-end RTO. Include access, tool bootstrap and unlock delays in later drills. No timing claim here.

## Deliverables and decision points

Each row requires review of evidence and separate authorization before execution. Preserve failed and inconclusive runs.

| Checkpoint | Exit evidence |
|---|---|
| 3.1 [Architecture](stage-24-cp5-3-1-encryption-architecture.md) | Approved decisions, risks, dependencies and acceptance contract documented |
| 3.2 [Tooling](stage-24-cp5-3-2-encryption-tooling-spec.md) | Approved sources, tested version combinations, synthetic results and explicit environment gaps |
| 3.3 Custody | Operator alone generates PREPARED key, verifies binding and vault retrieval outside development tooling |
| 3.4 Kit | Operator builds both media, checks independent bootstrap and verifies each before replacing anything |
| 3.5 Validation | Positive, negative, isolation and three actual custody tests on synthetic content before activation |
| 3.6 Rotation | Disposable two-generation exercise and separate compromise review |
| 3.7 Acceptance | Owner signs technical and operator results separately, records exceptions, integration gates, responsible operator and next review |

## Acceptance ledger

Every row starts unexecuted. Record separate synthetic, operator and integration entries with UTC, environment class, exact versions, test ID, expected vs observed result, sanitized evidence reference and reviewer. Record PASS, FAIL, BLOCKED or INCONCLUSIVE. Keep only aggregate outcomes and opaque references here. No raw transcripts, secrets, personal data or locations. Missing evidence blocks the corresponding claim.

| ID | Prerequisites | Expected result | Actual | Evidence required / collected |
|---|---|---|---|---|
| RK-01 | Known synthetic bytes and approved public binding only | Complete ciphertext and matching Key ID, independent round trip | Local synthetic PASS 1.3.1 | [Run report](stage-24-cp5-3-2-encryption-tooling-report.md) ·  Stage exits, size and digest match |
| RK-02 | Isolated operator session, Bitwarden MFA and challenge | Vault-only retrieval decrypts challenge exactly | Not run | Vault path attestation and match |
| RK-03 | Fresh session, A alone and separate physical phrase | Kit opens and each required key decrypts its challenge | Not run | A inventory and match counts |
| RK-04 | Reset session, B alone and physical phrase | Same results without A or cache | Not run | B inventory and match counts |
| RK-05 | Unrelated disposable identity | Nonzero exit, nothing promoted | Local synthetic PASS 1.3.1 | [Run report](stage-24-cp5-3-2-encryption-tooling-report.md) ·  Exit and publication flag |
| RK-06 | Bit flip and tail truncation separately | Reject both even after partial output | Local synthetic PASS 1.3.1 | [Run report](stage-24-cp5-3-2-encryption-tooling-report.md) ·  Two failure records and cleanup |
| RK-07 | Authorized production boundary inventory | No backup identity or recovery access in runtime, mounts, configuration, staging or deployment inputs | Not run | Scoped operator review and exclusions |
| RK-08 | Two disposable bindings, second validated and activated | New artifact selects second ID and recovers with second key | Not run | Transition record and match |
| RK-09 | Original artifact and retired first identity | Original bytes recover without rewriting history | Not run | Old ID, unchanged ciphertext digest and match |
| RK-10 | Clean replacement host, no devices, vault or production | Each offline path independently restores necessary access | Not run | Dependency checklist and elapsed time |
| RK-11 | Defined repository/history, diagnostics, logs and failure outputs | No secret exposure in reviewed scope | Not run | Redacted review scope, counts and limitations |
| RK-12 | Authorized isolated host and synthetic challenge | Automated full recovery, no content display, teardown verified | Not run | Isolation, match and cleanup attestations |

Technical reviewer owns reproducibility and failure evidence. Operator owns secret custody, periodic checks and private attestations. Owner decides activation, exceptions and acceptance. Carry deferred production and remote checks forward explicitly. CP5.3 cannot certify full DR.

### Ubuntu and interoperability evidence · 2026-12-12

Owner accepted local macOS 1.3.1 synthetic results. [Ubuntu preflight and package disposition](stage-24-cp5-3-2-encryption-tooling-report.md#ubuntu-qualification-preflight--2026-12-12) confirm a cached matching Ubuntu 24.04.5 amd64 image, no installed age and no public candidate meeting USN-8372-1. No Linux executable tested.

| Scope | Prerequisite and expected outcome | Actual |
|---|---|---|
| RK-01 | Approved Linux build, generated classic key, matching recipient/ID and byte-exact Mac ↔ Linux round trips | Blocked before package acquisition |
| RK-05–06 | Both readers reject unrelated identity and damaged or shortened artifacts without publication | Linux and mixed runs blocked |
| Kit compatibility supporting RK-03–04 | Synthetic tar matches in both directions and incorrect phrase fails | Blocked. Actual USB custody remains untested |
| RK-11–12 | Fresh offline container recovers only intended fixture with no prior state, leaked plaintext or failed output | Image inspection only. Recovery and isolation validation pending |

No production, independent-device or custody acceptance follows from container testing. Preserve all previous evidence, G01–G12 and CP5-F01.

### Cross-version results · 2026-12-12

[Execution evidence and production blocker](stage-24-cp5-3-2-encryption-tooling-report.md#cross-version-execution--2026-12-12) supersede the preflight holds for this synthetic pair only. macOS x86_64 1.3.1 ↔ Ubuntu 24.04.5 amd64 1.1.1-1ubuntu0.24.04.3.

| Scope | Actual outcome |
|---|---|
| RK-01 | PASS both directions, including classic recipient derivation, external binding match and mismatch rejection |
| RK-05, RK-06 | PASS both readers, wrong key, altered and truncated input rejected independently |
| Kit support for RK-03–04 | PASS both synthetic tar directions and wrong phrases. No USB or real custody acceptance |
| RK-11 | Private streams and temporary workspace controls exercised. Repository/history and full log review outstanding |
| RK-12 | PASS fresh offline disposable Linux reader within container scope. Independent equipment and operator recovery pending |

USN-8372-1 remains a production qualification blocker. No waiver, Pro dependency or approval of a replacement build. No other RK rows or G01–G12 and CP5-F01 closed.

### Upstream 1.4.0 acquisition gate

2026-12-12 · Previous macOS 1.3.1 ↔ Noble 1.1.1 compatibility accepted. [Candidate pins, security review and proposed procedure](stage-24-cp5-3-2-encryption-tooling-report.md#upstream-140-acquisition-gate) recorded. Published digests reviewed only. Acquisition and authenticity verification await approval.

| Scope | Required evidence | Actual |
|---|---|---|
| Candidate admission | Both digest matches, authenticated Sigsum verification, Linux amd64 and both v1.4.0 versions | Pending acquisition |
| RK-01, RK-05–06 | Classic X25519 bindings, round trips and negative tests locally in Linux and with Mac 1.3.1 both ways | Not run for candidate |
| Kit support for RK-03–04 | Synthetic passphrase tar interoperability and wrong-phrase rejection | Not run for candidate |
| RK-11–12 | Sanitized diagnostics, fresh isolated recovery and cleanup | Not run for candidate |

Production qualification remains open. The affected Ubuntu package stays excluded. No change to RK-07, real custody, independent-device acceptance, G01–G12 or CP5-F01.

### Upstream acquisition results

2026-12-12 · Both approved file digests matched. [Verifier preparation blocked](stage-24-cp5-3-2-encryption-tooling-report.md#acquisition-results-and-go-approval-hold) by Go 1.23.0 minimum versus installed 1.20.4. Signing-key authentication and proof verification pending. No candidate execution or RK status change. Production qualification remains open.

### Verified upstream candidate

2026-12-12 · [Verification and test evidence](stage-24-cp5-3-2-encryption-tooling-report.md#verified-upstream-qualification) supersedes the Go hold. Historical release key continuity, both digests, Sigsum policy and Linux amd64 v1.4.0 identity passed. RK-01, RK-05 and RK-06 passed synthetically across both Mac 1.3.1 directions. Kit interoperability passed without testing real RK-03/04 custody. RK-12 passed for a fresh offline container. RK-11 scoped output checks passed, broader review remains pending. Embedded Go advisory review remains for deployment. No live deployment, RK-07, independent device or custody acceptance. The earlier Noble package stays excluded.

### Final assessment · 2026-12-13

[ACCEPTABLE WITH DOCUMENTED RESIDUAL RISK](stage-24-cp5-3-2-final-report.md) for the pinned pair and restricted workflows. Embedded Go review completed. Production installation and independent-device recovery remain open. CP5.3.3 awaits operator approval.
