# CP5.3.2 · Final tooling and embedded Go assessment

2026-12-13 · **ACCEPTABLE WITH DOCUMENTED RESIDUAL RISK** for the pinned upstream Linux amd64 v1.4.0 pair in the restricted workflows below. Technical recommendation for owner acceptance. No deployment or real custody authorization.

## Evidence and decision boundary

The owner accepted [authenticity and isolated qualification](stage-24-cp5-3-2-encryption-tooling-report.md#verified-upstream-qualification). That record preserves the archive, proof and executable pins, Sigsum verification, failed attempts and recovery matrix. Linux self-tests and both macOS 1.3.1 directions passed, including wrong credentials, corruption, truncation and fresh-container recovery. Eight control tests passed. These demonstrate behavior on synthetic inputs only.

On 13 December the retained archive and both member SHA-256 values matched those pins. Existing Go 1.20.4 read non-executable temporary copies with `go version -m`. Both reported filippo.io/age v1.4.0, go1.27.0, linux/amd64 and CGO_ENABLED=0. Command paths ended in cmd/age and cmd/age-keygen respectively. Both list hpke 0.4.0, x/crypto 0.55.0, x/sys 0.47.0 and x/term 0.45.0. The age CLI also lists edwards25519 1.2.0 and nistec 0.0.4. Temporary copies were removed. The newer verifier compiler did not patch either executable.

This is a published-advisory and build-inventory review. govulncheck was unavailable on PATH. No scanner was acquired, no binary executed today and no rebuild performed. Module metadata does not establish linked standard-library functions or runtime reachability. This review does not certify all third-party modules, macOS, Docker, the uploader or the upstream build environment.

## Go security fixes through 1.27.5

[Go release history](https://go.dev/doc/devel/release#go1.27.0) identifies no security fixes in 1.27.1. The four linked announcements below identify 34 fixes. Numbers are CVE-2026 suffixes. The rows group fixes by the operation required. No reviewed issue was confirmed applicable to either approved runtime workflow. This conclusion depends on the operational boundaries, not merely the compiler version.

| Fixed in | CVE-2026 identifiers | Applicability to both Linux executables |
|---|---|---|
| [1.27.2](https://groups.google.com/g/golang-dev/c/DaXYwdKVkRA) | 97032, 78659, 97031, 94440, 56866, 94439, 78669, 78660, 78667, 78663 | HTTP client/server, TLS handshake and MIME header handling. Neither CLI is assigned network transport or MIME parsing. Backup contents are opaque bytes. |
| 1.27.2 | 94448, 97030 | No HTML template rendering in the approved commands. |
| 1.27.2 | 56857 | Windows filesystem behavior excluded by verified Linux target. |
| 1.27.2 | 94444, 94447 | Go command dependency verification during builds. No Go command or toolchain fetch during encryption, key generation or recovery. |
| [1.27.3](https://groups.google.com/g/golang-announce/c/66pojueaQek) | 111943 | Certificate authority trust handling. Native recipients and local identities do not use X.509 validation. Review network clients separately. |
| [1.27.4](https://groups.google.com/g/golang-announce/c/iY8TY0wWgbM) | 97054 | Requires an HTTP server, outside both roles. |
| 1.27.4 | 97033–97043 inclusive | Build inputs and compiler, linker or cgo processing. Potential upstream build-chain concern only. No compilation at runtime. Disabled cgo narrows exposure but cannot prove build integrity. |
| [1.27.5](https://groups.google.com/g/golang-announce/c/m-SiZ8ZdQyI) | 97053, 97044, 97049, 97048, 97047 | Proxy, HTTP, media type and multipart operations outside both CLI roles. |
| 1.27.5 | 97050 | Potential if untrusted JSON is decoded. Neither native key generation nor these encryption and decryption commands decode the bundle manifest. A separate manifest reader needs its own review. |

**Potential versus confirmed.** The 13 build-related fixes warrant supply-chain caution. The qualified release is a signed upstream artifact. Its proof establishes release authenticity and transparency, without independently reproducing the original build or proving what inputs its builders processed. No evidence of an affected build was established. JSON and network advisories become relevant to reassess if responsibilities expand. No listed fix directly concerns the selected native X25519 or passphrase operation. No claim of absolute security follows.

## Operational limits and residual risk

- **Production encryption.** Install only the pinned age executable after separate approval. Use explicit reviewed classic public binding, bounded local streams, checked producer and writer exits, and a separate transport process. Never invoke plugins, SSH identities, key generation or decryption on production. A compromised host may read live data or change future recipients. Encryption and SHA-256 cannot authenticate backup origin. Preserve CP5.4 trusted selection and exact-version gates.
- **Isolated recovery.** Keep the verified reader and keygen off the routine host. Use a clean offline environment, trusted identity sources and private bounded staging. Limit input size, time and memory, especially for passphrase work. Discard all partial plaintext on any failure. Do not extract before complete verification. Corruption, resource exhaustion, privileged access and stale offline tooling remain risks.
- **Both.** Classic X25519 retains the accepted future quantum risk. Freeze the qualified pins, review advisories monthly and before deployment or recovery, and reassess on new relevant advisories, changed roles or artifacts. Stop affected use on credible exposure. Reverify and retest replacements. Updating host Go alone cannot patch these static binaries. The previously tested public Ubuntu package remains excluded. No Ubuntu Pro dependency.

## Outstanding acceptance requirements

| Owner and gate | Required evidence | Status |
|---|---|---|
| Operator · actual production installation / RK-07 | Separate authorization, approved root-owned executable hash, path and version, service-user synthetic encryption, public-only configuration and absence of recovery material, rollback check | Open, no host access |
| Operator · independent-device recovery / RK-10 and RK-12 | Separate clean hardware, independently available authenticated tools, no current devices or vault, real offline routes, elapsed time and teardown | Open, container evidence only |
| Operator · RK-02–04 and RK-11 | Vault and both media challenges, secret-handling and broader diagnostics review | Open |
| Owner · integration and DR | Trusted bundle origin and remote selection, restore and reconciliation evidence, later timed drill | Deferred to applicable CP5 gates |

G01–G12 and CP5-F01 retain their original status. CP5.2.6 remains independent. Next decision is approval of the [operator custody plan](stage-24-cp5-3-3-key-generation-custody-plan.md).
