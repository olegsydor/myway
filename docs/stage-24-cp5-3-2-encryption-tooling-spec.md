# Stage 24 · CP5.3.2 Encryption tooling proposal

2026-12-12 · Preparation only. **STOP before implementation.** No package changes, downloads of binaries, key generation, encryption tests or remote checks performed.

## Source review and compatibility decision

The [upstream project](https://github.com/FiloSottile/age) supplies age and age-keygen. Review the [CLI manual](https://github.com/FiloSottile/age/tree/v1.4.0/doc), [v1.4.0 release notes](https://github.com/FiloSottile/age/releases/tag/v1.4.0) and [tagged keygen implementation](https://github.com/FiloSottile/age/blob/v1.4.0/cmd/age-keygen/keygen.go) together. The [Homebrew formula](https://formulae.brew.sh/formula/age) lists 1.4.0. [Ubuntu Noble updates](https://packages.ubuntu.com/en/noble-updates/age) lists 1.1.1-1ubuntu0.24.04.3 in Universe. These are review snapshots, not installed versions or permanent pins.

**Compatibility hazard.** Upstream 1.4.0 defaults to hybrid post-quantum generation and warns about classic recipients. For an approved 1.4.0 synthetic profile explicitly select `age-keygen -pq=false`. For 1.1.1 check the packaged manual and confirm classic generation without that newer flag. Never guess flags or silently fall back. Derive with `age-keygen -y`, require a single canonical classic X25519 recipient matching the full expected value, and reject hybrid, SSH, plugin, multiple and malformed inputs. Prefix alone is insufficient. Use explicit `age -r` for backup encryption and `age -d -i` for isolated recovery. Use `age -p` only for kit packaging with an interactive terminal. No unattended passphrase injection.

Keep the approved classic profile pending owner review of [upstream quantum guidance](https://age-encryption.org/pq-warning). Changing recipient type requires a new decision and interoperability plan. Record expected warnings by category without suppressing errors. Requalify changed builds before use.

## Environment prerequisites and acquisition options

| Target | Evidence and proposed route after approval | Required checks |
|---|---|---|
| Operator Mac | Read-only shell observation reported Darwin x86_64, macOS 26.7.3 and Homebrew on PATH. Neither executable resolved there. Candidate `brew install age`. | Confirm actual CPU vs translated shell, supported OS and bottle, trusted Homebrew source and bottle digest. Stop for review if source build required. |
| Ubuntu production | [Recorded baseline](stage-24-checkpoint-1.md) is Ubuntu 24.04 LTS x86-64. Rehearse on disposable equivalent first. Candidate `apt install age`. | Check approved Universe access, signed APT metadata, candidate origin, security maintenance, package hashes and simulated dependency changes. No live inspection or installation here. Only public-recipient operation in production. |
| Independent recovery | Prefer clean disposable Ubuntu matching the tested architecture, bootstrapped without operator devices, production or vault. | Trusted OS, verified offline tool distribution and dependencies, private TTY, protected scratch, tar, exFAT read support, SHA-256 utility and adequate memory for passphrase mode. Test disconnected after provisioning. |

For all targets resolve actual binary paths, package ownership, exact revision, CLI versions and help, architecture and available resources. Require trusted executable directories, restrictive creation mask, bounded storage, no tracing or captured terminal, controlled swap and dumps. A bundled keygen executable is not a private identity. Never generate an identity on production.

If package versions diverge incompatibly or offline bootstrap needs standalone tools, evaluate matching official OS/CPU [release archives](https://github.com/FiloSottile/age/releases/tag/v1.4.0) under separate approval. Verify the exact archive and proof before extraction using [upstream Sigsum instructions](https://github.com/FiloSottile/age/blob/v1.4.0/SIGSUM.md), independently trusted signing key, verifier and witness policy. Reject missing or invalid proof. Record verified artifact SHA-256 for transfer checks. A digest from the same untrusted download is insufficient. Retain the qualified distribution, dependencies and trust material independently outside the fixed kit layout. Rehearse bootstrap without GitHub. Upstream Go installation adds compiler and dependency trust requirements and is unnecessary for the proposed workflow.

## Proposed implementation and acceptance

1. Obtain approval for target builds, acquisition and disposable environments. First implement a read-only preflight and one synthetic self-test entry point outside application runtime. No implicit installation, network, storage SDK, production configuration, real identity input or discovery of operator secrets. Fail on unknown profiles. Separate live changes require their own approval.
2. Operator reviews one sanitized preflight summary and starts one disposable run. Generate two throwaway identities in protected ephemeral storage outside the checkout. Give the encryption process only one reviewed public recipient. Use fixed non-personal fixtures including a multi-chunk stream. Pass only synthetic artifacts and necessary disposable test material between isolated test environments via controlled transfer.
3. For each approved producer build encrypt with public binding and hash closed ciphertext. On each approved recovery build decrypt fully and compare byte count and SHA-256 against independent fixture expectations. Test Mac and Ubuntu producers against both readers, including same-build controls. Repeat with standalone recovery build if selected. Record each pair independently. A same-host pass cannot qualify another combination.
4. Exercise wrong identity, malformed or mismatched binding, altered payload, truncated final chunk, failed upstream producer, interrupted write and unwritable destination. Require overall failure, no published artifact or accepted plaintext and cleanup after restart. Test the digest gate and age failure independently. Include a late failure after some plaintext has streamed.
5. In a private disposable TTY perform a separate synthetic tar passphrase round trip and wrong-phrase rejection with manual prompts. No recorded input or real kit. Verify disconnected recovery and inventory without printing contents. Keep real custody tests for CP5.3.3–5 and rotation for CP5.3.6.
6. Check diagnostic and workspace outputs for disposable identity leakage without printing matches. Verify cleanup on success and failure. Report only run ID, UTC, platform/build/source verification, pair, case, stage exits, equality flags, publication state, cleanup and elapsed time. Preserve sanitized failure evidence. No raw stderr, terminal recordings or secret paths.

Technical acceptance requires verified acquisition, reproducible preflight, all required pairs and negative controls passing, isolated bootstrap, clean diagnostics and reviewer sign-off. Map results to [RK-01, 05, 06, 11 and 12](stage-24-cp5-3-encryption-recovery-kit-spec.md) within tested scope only. Document missing targets as blocked. A disposable Ubuntu pass does not prove production readiness or RK-07. Keep production qualification, actual USB and Bitwarden evidence, authenticated bundle selection and exact-version remote recovery separately gated.

## Decisions before proceeding

- Owner to confirm classic X25519 risk disposition and approve specific Mac and disposable Ubuntu acquisition routes. Decide whether mixed package builds or a common verified release should be qualified.
- Select independent recovery hardware, trusted offline distribution custody and responsible reviewer. Confirm bootstrap materials remain available without current accounts. No secrets or physical locations belong in this decision record.
- Before activation, approve registry change control and independent verification source. CP5.4 must resolve provenance and trusted version selection. CP5.2 must supply storage evidence independently.

Next authorization covers only the agreed CP5.3.2 implementation scope. No automatic progression to real keys, production, Backblaze, commits or pushes.
