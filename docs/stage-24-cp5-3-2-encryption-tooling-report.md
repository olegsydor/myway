# Stage 24 · CP5.3.2 synthetic tooling report

2026-12-12 · Implementation authorized. Local 1.3.1 tests passed. Cross-version and isolated qualification blocked. CP5.3.1 accepted by owner. This update supersedes the approval status in the [preparation proposal](stage-24-cp5-3-2-encryption-tooling-spec.md). No authorization for CP5.3.3.

## Local qualification update · 2026-12-12

Owner approved only the listed Intel 1.3.1 bottle for local synthetic tests. Checked homebrew/core version, origin and digest before installation. With auto-update disabled, Homebrew verified and poured the Sonoma rebuild via `brew install --force-bottle age`. Independent shasum -a 256 on the cached archive matched the full digest below. Both /usr/local/bin executables reported v1.3.1. No additional version installed. This approval does not qualify the older build for production.

Local 1.3.1 → 1.3.1 with --kit passed. Initial kit attempt hit sandbox denial opening /dev/tty. A terminal retry timed out. A fresh run with a private pseudo-terminal synchronized disposable inputs to four prompts and exited 0 with kit and cleanup PASS. No real material used. These are local results only.

## Decision and acquisition review (before installation)

The owner retains native classic X25519 despite the [upstream long-term quantum risk](https://age-encryption.org/pq-warning). An adversary could retain ciphertext for future decryption. No hybrid production keys. Keep the algorithm profile explicit per registry generation and retain compatible readers for history. Any migration needs separate approval, new IDs, compatibility and custody tests.

- Local shell reports Darwin x86_64, macOS 26.7.3, Python 3.10.5 and Homebrew. Neither CLI resolved. The [current 1.4.0 formula](https://formulae.brew.sh/formula/age) lists Apple Silicon bottles only for macOS. Local cached homebrew/core metadata instead lists 1.3.1, Intel Sonoma bottle rebuild 1, ghcr.io/v2/homebrew/core/age, SHA-256 `2bc02da642592314389de73ad5e955ff14c0f66ca7c86dd4a6ab2b1a1dc8d0d3`. A cache entry proves neither current support nor installation. No bottle was fetched or verified.
- Conditional local option requiring approval is Homebrew 1.3.1 bottle only, auto-update disabled, no source build. Recheck origin, architecture compatibility, revision, digest and advisories immediately before acquisition. Require Homebrew verification and compare downloaded bytes with reviewed digest before use. Check installed receipt and both executables. Stop on drift. Otherwise separately approve an official supported release and Sigsum procedure per proposal.
- Docker daemon unavailable locally. No Ubuntu rehearsal. [Ubuntu USN-8372-1](https://ubuntu.com/security/notices/USN-8372-1) lists Noble fix 1.1.1-1ubuntu0.24.04.3+esm1 for CVE-2024-56327. The [public package listing](https://packages.ubuntu.com/en/noble-updates/age) alone does not establish this fix. Require verified patched revision or documented superseding fix and current advisory review, signed APT origin and hashes. CLI version alone cannot confirm backports. Otherwise evaluate verified upstream separately.
- Profile behavior reviewed against tagged keygen sources for [1.1.1](https://github.com/FiloSottile/age/blob/v1.1.1/cmd/age-keygen/keygen.go), [1.3.1](https://github.com/FiloSottile/age/blob/v1.3.1/cmd/age-keygen/keygen.go) and [1.4.0](https://github.com/FiloSottile/age/blob/v1.4.0/cmd/age-keygen/keygen.go). Only the oldest uses implicit classic generation. Later profiles explicitly disable PQ. Source review is separate from binary qualification.

## Reproduction

Use Python 3.10+ in the repository root. The first command requires no age installation. For remaining commands substitute absolute trusted binary directories after acquisition approval and verification. Both executables must report the same supported version per directory. Never supply identities or data.

```sh
python3 -B -m unittest discover -s tests -p test_age_synthetic.py -v
python3 -B scripts/age_synthetic.py /path/to/writer/bin --kit
python3 -B scripts/age_synthetic.py /path/to/writer/bin /path/to/reader/bin --kit
python3 -B scripts/age_synthetic.py /path/to/reader/bin /path/to/writer/bin --kit
```

[Runner](../scripts/age_synthetic.py) uses only generated disposable identities, a fixed multi-chunk fixture and a synthetic tar. Use a private TTY and disposable nonempty phrase only. Enter it twice for encryption and once for recovery, then a different phrase. Each command has a 30-second subprocess timeout. Omitting the switch skips kit qualification. Both builds must run on the test host. Repeat same-version controls for each build. Cross-build local runs cannot certify different OS environments. Repeat on isolated equivalent targets and verify offline bootstrap separately.

The registry and digest record live in memory. Synthetic reader verification precedes local publication by hard link on a private POSIX filesystem. This is a bounded fixture check, unsuitable for production streaming or removable exFAT staging. Never deploy this runner to production. The writer receives only the public recipient and fixture, but the local processes share a user. This provides no privilege isolation proof. No upload or backup success status exists. SHA-256 checks byte integrity against a trusted expectation. Neither the record nor encryption proves provenance. CP5.4 owns that decision.

## Evidence and gaps

| Case | Expected | Actual and evidence |
|---|---|---|
| [Control tests](../tests/test_age_synthetic.py) | Reject invalid bindings, broken producer, incomplete output, wrong plaintext, failed sync/link, collision, changed digest, failed child with diagnostics and unsupported versions | 8/8 passed via unittest with test doubles. No CLI cryptography exercised. |
| Missing binaries | Fail closed before creating fixtures | Local /usr/local/bin preflight exited 1 with sanitized failure |
| RK-01, RK-05, RK-06 | Real round trip, wrong identity, bit flip and late truncation rejected by actual age where applicable | PASS local 1.3.1, including full recipient derivation, multi-chunk match, wrong key, last-byte flip and truncation |
| Kit and cross-version matrix | Tar exact match, wrong phrase rejected and all build pairs pass both directions | PASS local 1.3.1 synthetic tar byte match and wrong phrase rejection. Other builds blocked pending separate acquisition approval |
| RK-11, RK-12 | Sanitized real runs and protected isolated teardown | Simulated child output suppressed. Local CLI output sanitized. Comprehensive diagnostics review, abrupt termination cleanup and clean-host exercise pending |

No acceptance ledger row closed. Run on protected scratch only. Normal context cleanup cannot handle forced termination or guarantee secure erasure. Inspect abandoned scratch after interruption. Preserve sanitized run IDs, times, build digests, pair outcomes and reviewer evidence on future runs. No production, storage, vault or media operations. G01–G12 and CP5-F01 remain open. CP5.2.6 remains independent. Resolve tooling qualification before requesting custody execution.

## Ubuntu qualification preflight · 2026-12-12

Owner accepted the macOS synthetic results. Rechecked macOS 26.7.3 x86_64, age and age-keygen v1.3.1. Docker Desktop was available on recheck, context desktop-linux, client and amd64 engine 29.9.3. The earlier daemon observation is historical.

**Proposed target** — cached Docker Official Image tag ubuntu:24.04, local RepoDigest `ubuntu@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b`, image ID `sha256:2b147973fd863c93ced60f325461fe0e262b91317b008e6a2d961f13e81af0e4`. Local metadata identifies this image. No remote image provenance verification or pull. Explicit linux/amd64, image inspection and dpkg architecture agree. Ubuntu 24.04.5 LTS matches the [recorded production release and CPU](stage-24-checkpoint-1.md). Docker shares the VM kernel and cannot establish production equivalence.

**Actual checks** — offline read-only disposable container found no installed age package. Separate disposable read-only container used temporary memory for signed APT index refresh and simulated installation only. Both used --pull=never and --rm, no host mounts or named volumes. Ubuntu archive keyring verification succeeded. No package payload downloaded. No Ubuntu executable versions observed.

| Signed APT field | Observed |
|---|---|
| Sources | archive.ubuntu.com/ubuntu noble-updates/universe and security.ubuntu.com/ubuntu noble-security/universe, amd64 |
| Candidate | 1.1.1-1ubuntu0.24.04.3, only age would be added |
| Filename | pool/universe/a/age/age_1.1.1-1ubuntu0.24.04.3_amd64.deb |
| Expected SHA-256 | `22ed034e16d8a7662d94dbb8d9f644f01284c6d87bc6b619903e38ba91125337` |

**Security disposition** — [USN-8372-1](https://ubuntu.com/security/notices/USN-8372-1) identifies Noble's patched revision as 1.1.1-1ubuntu0.24.04.3+esm1 (ESM Apps) for [CVE-2024-56327](https://ubuntu.com/security/CVE-2024-56327). The public candidate precedes this backport. Its presence in noble-security does not satisfy this notice. No fixed revision offered by configured sources. Do not qualify the public candidate for deployment. No Pro credentials requested or inherited.

**Approval gate** — prefer a separately supplied authenticated fixed Ubuntu package with signed metadata or separately reviewed upstream release. For compatibility evidence only, the owner may authorize the exact public candidate above in disposable isolation. Recheck signed metadata and compare actual package SHA-256 before extracting to temporary storage. Abort on drift. Do not execute it during acquisition. No installation on macOS or production. Public-build results cannot qualify a patched build.

After approval record exact package and CLI versions. Test in fresh --rm --pull=never --network none read-only containers with empty environment except minimal PATH/HOME, no inherited credentials, no host directories, dropped capabilities, no-new-privileges and private tmpfs. Transfer only verified binaries and deliberately selected synthetic inputs over controlled streams. Generate Linux identities, compare full recipients and Key IDs, test each OS as sender and receiver for both X25519 and interactive passphrase tar, reject wrong identity/phrase and bit flips/truncations and verify no failed output promoted. Repeat decryption in a new container without prior state. Compare fixture hashes internally and retain only sanitized outcomes. The same-host directory runner alone cannot exercise this boundary.

All Linux and mixed-platform cryptographic cases remain **BLOCKED before acquisition**. Neither production nor independent-device recovery is covered. CP5.3.3 remains gated.

## Cross-version execution · 2026-12-12

This run supersedes the earlier acquisition hold for isolated synthetic compatibility only. **Production qualification remains blocked by USN-8372-1.** No acceptance of Ubuntu Pro, other packages or production changes.

- Mac writer/reader ran macOS 26.7.3 x86_64, Homebrew 1.3.1 Sonoma bottle rebuild 1, age and age-keygen v1.3.1.
- Linux writer/reader ran the above pinned Ubuntu 24.04.5 amd64 image, Docker 29.9.3 with explicit linux/amd64, dpkg-deb revision 1.1.1-1ubuntu0.24.04.3 amd64, age and age-keygen both 1.1.1. No native-architecture substitution.
- Refreshed signed APT indexes and checked the exact candidate and download URI. Downloaded only the approved 1,629,868-byte archive from archive.ubuntu.com/ubuntu noble-updates/universe using apt-get download. SHA-256 matched the preflight value in acquisition, on macOS and inside each offline container before extraction. No execution of package contents during acquisition. No installation or image pull.
- Initial non-root extraction into the tmpfs root failed with exit 2. Extracting into a private user-created subdirectory succeeded. Two subsequent disposable suite runs exited 0. The second added explicit binding negatives and generated the unrelated Linux identity inside the fresh reader. Final temporary Python harness SHA-256 `0b6d8ebf740d301b6b0354ddc0406c2d1d53408a1349e7a63e1aabfc52b74ec9`. This separate harness exercised the actual CLIs across Docker streams, outside the same-host runner.

| Case | Mac → Linux | Linux → Mac |
|---|---|---|
| Derive each generated classic recipient on both platforms, compare full value, require X25519 ciphertext header | PASS | PASS |
| Compare external test tuple of Key ID, recipient and ciphertext SHA-256 against receiver expectation, reject changed ID and unrelated recipient | PASS | PASS |
| 262,400-byte multi-chunk fixture SHA-256 after complete decryption | PASS | PASS |
| Unrelated identity, last-byte bit flip, one-byte truncation separately | PASS, each CLI exited 1 | PASS, each CLI exited 1 |
| Interactive passphrase-encrypted synthetic tar, exact recovered archive bytes | PASS | PASS |
| Wrong disposable phrase | PASS, exit 1 and no nonempty result | PASS, exit 1 and no nonempty result |

Each direction modeled a separate synthetic registry. Key IDs are external metadata, not an age feature. These checks prove interoperability and integrity against a known fixture, not origin or authenticity. The eight local control tests also passed again.

**Isolation evidence.** Non-root containers used no network, read-only root, private tmpfs, no host mounts, no capabilities, no-new-privileges, disabled container logging and no inherited operator environment in test processes. The writer was removed before creating the Linux reader. Only the verified package, disposable Linux identity and synthetic ciphertext inputs were supplied for recovery. Empty HOME, no vault or host credentials. A fresh unrelated key was generated for rejection. The macOS harness used private temporary storage and in-memory buffers, including disposable identity transfer. Synthetic phrase input used a private pseudo-terminal. Failed plaintext streams were captured and discarded without publication. Late failure can release a prefix to the private process. No claim of zero plaintext in memory, secure erasure, hostile administrator isolation or comprehensive log audit. Containers were removed on exit, no persistent volumes. The shared Mac and Docker VM do not establish independent-device recovery.

### Production options reviewed without acquisition

1. Keep the official Ubuntu route first. Require a public Noble backport explicitly fixing CVE-2024-56327 or documented equivalent and verify the exact signed revision. None was offered. The [Ubuntu notice](https://ubuntu.com/security/notices/USN-8372-1) lists +esm1 under ESM Apps. This route remains outside approval. No Pro enrollment or dependency.
2. Within the approved fallback strategy, propose [official upstream v1.4.0](https://github.com/FiloSottile/age/releases/tag/v1.4.0) Linux amd64 for separate qualification. The [Go age advisory](https://github.com/advisories/GHSA-32gq-x56h-299c) identifies 1.2.1 as the upstream fix. 1.4.0 includes that fix. Recheck current advisories, independently authenticate [Sigsum trust material and release proof](https://github.com/FiloSottile/age/blob/v1.4.0/SIGSUM.md), record digest and both versions, require explicit classic generation in isolated tests and rerun the matrix before deployment review. No alternative downloaded or installed. Upstream patch monitoring needs an assigned operator.

CP5.3.2 compatibility evidence is complete for this pair only. Patched production-build qualification, independent offline bootstrap, real custody and production checks remain outstanding. CP5.3.3 has not started.

## Upstream 1.4.0 acquisition gate

2026-12-12 · Owner accepted the previous compatibility matrix and approved evaluation of this candidate. Metadata review only. **Production qualification remains open.** No release payload, proof or verifier acquired. No upstream runtime results yet.

### Acquisition pin

The [official v1.4.0 assets](https://github.com/FiloSottile/age/releases/expanded_assets/v1.4.0) publish these SHA-256 values. They are expectations, not measurements of local bytes.

| Exact official source | Published SHA-256 |
|---|---|
| [age-v1.4.0-linux-amd64.tar.gz](https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-linux-amd64.tar.gz) | `63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd` |
| [age-v1.4.0-linux-amd64.tar.gz.proof](https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-linux-amd64.tar.gz.proof) | `ceca6514c1e74e3e17de97e17736b0b1cfc59deab9a11bb9ac12ef4b2477f865` |

Expect age and age-keygen v1.4.0, Linux ELF x86-64, upstream build without Ubuntu package revision. Use the cached digest-pinned Ubuntu 24.04.5 linux/amd64 environment above. No other architecture qualifies.

[GO-2024-3344](https://pkg.go.dev/vuln/GO-2024-3344) / [GHSA-32gq-x56h-299c](https://github.com/advisories/GHSA-32gq-x56h-299c) covers plugin-name validation before upstream 1.2.1. The candidate includes that fix. [USN-8372-1](https://ubuntu.com/security/notices/USN-8372-1) remains a blocker for the previously tested public Noble package. No Pro dependency. [Release notes](https://github.com/FiloSottile/age/releases/tag/v1.4.0) also describe bounded armor line handling and the new hybrid default. Preserve classic X25519 using [age-keygen -pq=false](https://github.com/FiloSottile/age/blob/v1.4.0/cmd/age-keygen/keygen.go) in disposable tests. Review warnings without suppressing failures. Recheck advisory status and embedded Go build/dependency versions after acquisition. This metadata review cannot certify the binary or exclude other issues.

### Proposed procedure after separate approvals

1. Acquire only the exact pair above over HTTPS. Check both SHA-256 pins and stop on any mismatch. Independently authenticate the two release verification keys listed in [tagged SIGSUM.md](https://github.com/FiloSottile/age/blob/v1.4.0/SIGSUM.md) against trusted prior records or a separately authenticated maintainer channel. Do not bootstrap trust solely from the download location.
2. No sigsum-verify resolved on PATH. If separately approved, build the upstream-recommended sigsum.org/sigsum-go/cmd/sigsum-verify@v0.13.1 with Go module checksum verification enabled and disposable caches and GOBIN. Record verifier provenance, hash and policy. With the authenticated key file run the following before extraction. Require successful signature and witnessed log inclusion verification. Stop if trust material, verifier or policy cannot be validated.

```sh
sigsum-verify -k age-sigsum-key.pub -P sigsum-generic-2025-1 \
  age-v1.4.0-linux-amd64.tar.gz.proof < age-v1.4.0-linux-amd64.tar.gz
```

3. Inspect archive paths and types before extracting only expected regular executables into private staging. Check architecture, executable hashes, build metadata and both version outputs. Use offline non-root disposable containers as above. Repeat same-build and both Mac 1.3.1 directions, explicit classic generation, full public derivation and external ID binding with mismatch tests, exact round trips, passphrase tar, wrong key and phrase, corruption and truncation. Require fresh isolated recovery, no failed output publication, sanitized evidence and cleanup. Release authenticity does not establish backup provenance.
4. Only after qualification and separate deployment approval, stage just the verified age executable in a root-owned versioned directory outside application releases. Pin the version, archive digest and executable hash in reviewed deployment records. Use an absolute path, verify installed bytes and version as the service user, and atomically switch the configured path under the backup lock. No production identities or key generation. Stop on drift. Retain a prior qualified safe build for rollback. Never revert to a known affected version.
5. Operator reviews upstream advisories and releases monthly and on alerts, including Go runtime fixes. For suspected exposure suspend affected use and escalate coverage gaps. Authenticate, test and approve every replacement separately. Preserve historical reader compatibility. Reassess official Ubuntu packages when a documented public fix is available.
6. Before reliance, retain independently accessible offline copies of the exact verified archive, proof, authenticated keys, verifier and policy, hashes, compatible OS bootstrap materials and instructions outside the fixed secret-kit layout. Keep an independently protected digest record. Verify disconnected reconstruction on clean equipment without GitHub, production, Bitwarden or current devices at each change and six-month review. Retain required readers until historical dependencies expire. This preparation has not provisioned recovery media.

### Acquisition results and Go approval hold

2026-12-12 · Owner authorized the pinned release pair, temporary verifier and qualification conditional on authenticity. Both files downloaded from the exact GitHub release URLs above. Local shasum -a 256 matched both approved pins, including a separate digest readback. Archive remains unextracted and unexecuted in protected temporary staging. Recheck hashes on resumption.

Downloaded sigsum.org/sigsum-go@v0.13.1 via proxy.golang.org using sum.golang.org, temporary module cache and GOTOOLCHAIN=local. Module checksum `h1:q3LCLow8dWmy2hivXhEwu2uNeCwigIbLMwS1+CD35Lo=`. Its go.mod declares Go 1.23.0. Local Go 1.20.4 darwin/amd64 is insufficient. No suitable existing alternative located. Stopped before verifier build or any toolchain acquisition. Independent signing key authentication, Sigsum verification, binary inspection and synthetic qualification remain pending.

Proposed separate approval covers only temporary [Go 1.27.5 darwin/amd64](https://go.dev/dl/#go1.27.5) archive with published SHA-256 `830cfc7aa9cac957f03908131bee2a0e0e5d5b22f1596e2b5dcdd8740e1ee597`. Verify before extraction, invoke by absolute path with private caches and automatic toolchain switching disabled. No global installation. Previous deployment procedure remains conditional.

## Verified upstream qualification

2026-12-12 · Supersedes the Go approval hold. Official Linux amd64 v1.4.0 passed authenticity and isolated synthetic qualification. No production installation, custody or independent-device acceptance.

### Verification evidence

- Temporary go1.27.5.darwin-amd64.tar.gz from https://go.dev/dl/ matched the approved SHA-256 above before extraction. Absolute-path Go reported go1.27.5 darwin/amd64. GOTOOLCHAIN=local, GOENV=off, private HOME, caches and GOBIN. Build metadata confirmed sigsum.org/sigsum-go/cmd/sigsum-verify v0.13.1 with the previously recorded module checksum and Go 1.27.5. Verifier SHA-256 `7c91bfe2eb7dcb7cdc7b48b99853fd0d40c2d773bb8c15c9c86be0cabd514e35`.
- Independent historical continuity check via proxy.golang.org and signed sum.golang.org database in a fresh module cache. Prior filippo.io/age v1.3.1 module checksum `h1:hbzdQOJkuaMEpRCLSN1/C5DX74RPcNCk6oqhKMXmZi0=`. Both Ed25519 lines from its SIGSUM.md matched the v1.4.0 tagged key list byte for byte. Two-line file SHA-256 `ca60c0504ac65cc43ef180a34579ce6ed8f909b9136afef0ca42c88280f42cdc`. This authenticates continuity through an independent historical record, not personal identification of maintainers.
- Both published release digests rechecked successfully. Used the historical key file with sigsum-verify -P sigsum-generic-2025-1 on the pinned proof and exact compressed archive via stdin. Built-in policy recognized, exit 0. Only then inspected members and extracted the two regular executables. No plugins deployed.
- Both ELF x86-64, statically linked, report v1.4.0. SHA-256 age `6626cb0c408c915ed7a0142e07a372407b7026acc851ae9850bdfed17f5707af`, age-keygen `bcc001aa922dd062ebc8a83385abac101737e3cab7e7efc316097c374fabb7e3`. Both embed Go 1.27.0. The verifier compiler does not update the release binaries. [Later Go releases](https://go.dev/doc/devel/release#go1.27.0) contain security fixes. Review applicability to the pinned executable and intended usage before deployment. Version alone does not establish exposure.

### Execution evidence

Temporary harness SHA-256 `3bbf6d307749ec10a32a162ebbf255443492a0062e51e6d12f307b92c5237938`, exit 0. Same pinned Ubuntu image, offline non-root isolation and fixture sizes as the prior matrix. Pair tar SHA-256 `0f4ccf75b59b2dbd66dfa56cb855e7f15b2ca49633281f823c29cb86281b79c5` checked before transfer and inside both containers. Ubuntu 24.04.5 LTS x86_64 confirmed twice. Mac 26.7.3 x86_64 Homebrew v1.3.1. Explicit -pq=false on both platforms.

| Test | Result |
|---|---|
| Linux v1.4.0 self-test | PASS classic round trip, unrelated identity rejection and passphrase tar round trip |
| Mac → Linux and Linux → Mac | PASS both directions, full recipient derivation, X25519 header, external ID and recipient checks including mismatches, exact plaintext digest |
| Negative tests on both readers | PASS unrelated key, final bit flip and one-byte truncation rejected, failed streams discarded |
| Synthetic tar on both readers | PASS byte equality and incorrect phrase rejection, no nonempty failed result |
| Fresh Linux recovery | PASS new offline container after writer removal, empty HOME and only explicit synthetic inputs |
| Diagnostics and cleanup | PASS sanitized outcome output, disposable test directories and containers removed. Local control suite 8/8 passed again. Full repository and host audit remains separate. |

Temporary compiler, build caches and verifier removed after testing. Existing Go 1.20.4 unchanged. Keep the installation and retention procedure above conditional on deployment approval. No persistent recovery distribution provisioned. G01–G12 and CP5-F01 remain open.

### Final assessment · 2026-12-13

[ACCEPTABLE WITH DOCUMENTED RESIDUAL RISK](stage-24-cp5-3-2-final-report.md) for the pinned pair and restricted workflows. Embedded Go review completed. Production installation and independent-device recovery remain open. CP5.3.3 awaits operator approval.
