# Stage 24 · CP5.3.1 Encryption architecture and threat model

2026-12-12 · Approved design record. See the [acceptance ledger](stage-24-cp5-3-encryption-recovery-kit-spec.md). Procedures below are for later operator-controlled execution.

## Data flow and trust boundaries (ENC-01–03, 06, 09, 11–12)

Use standard binary age with a native X25519 recipient. No plugins, custom cryptography or KMS. Passphrase mode is reserved for the Secret Recovery Kit. Production may hold public backup recipients and narrowly scoped upload/verification credentials only for this workflow. Keep download/recovery, owner, MFA and administrative/retention access separate and off production. No production deletion, retention shortening or bypass rights.

1. Under the coordinated backup lock, validate resources, release dependencies and exactly one approved ACTIVE ID and recipient against the reviewed registry. Fail closed on mismatch. Preserve CP5 snapshot consistency, archive validation and internal manifest checksums. Encrypt sensitive metadata inside the bundle.
2. Stream the validated bundle through compression only where useful, then age. Avoid recompressing compressed dumps. Where validation needs staging, use bounded protected storage, directories 0700 and files 0600 or equivalent. Exclude sync, snapshots and diagnostic capture. Account for swap and crash dumps.
3. Write to a unique private partial file. Require successful exits from every producer, compressor, encryptor and writer, expected input completeness, nonempty closed output and successful SHA-256 over final ciphertext before atomic local promotion. A failed producer can yield valid encryption of a prefix. Never upload such output. Clean abandoned staging on error, interruption and restart. Deletion cannot guarantee flash or SSD erasure.
4. Bind opaque artifact ID, Key ID, size and ciphertext digest in the retry record. Recheck before reuse, stop on mismatch or compromise hold. Reuse identical verified ciphertext for transient upload retries under CP5 limits (5, 15, 30 minute delays). No plaintext fallback.
5. Only after exact remote version, size, content checksum or byte comparison, retention and release availability pass may the orchestrator atomically publish success. ETag alone is insufficient. Keep version and verification evidence independently accessible. Minimize external metadata to non-sensitive identifiers and verification fields. CP5.4 must define trusted origin, version selection and binding of external metadata to the encrypted manifest.
6. Recovery checks trusted selection and ciphertext integrity first. Decrypt in isolation to a protected sink, consume to EOF and require all exits and expected inventory/digests before extraction or use. Never pipe unvalidated output into a live restore. Production verification does not require decryption.

## Custody and independent bootstrap (ENC-04–05, 08, 10 · RK-D01–05, 08–15)

Keep editable handbook sources separately. Each dedicated USB has this root and no unrelated daily files.

```text
MYWAY-RECOVERY/
  README.txt
  recovery-handbook.pdf
  recovery-manifest.json
  SHA256SUMS
  myway-secret-recovery-kit.tar.age
```

README gives offline start order and stop conditions. PDF covers trusted tool acquisition, recovery sequence, verification and escalation. Proposed public manifest lists format revision, kit revision, required tool profile and non-secret Key IDs. SHA256SUMS covers the other four files, excluding itself. Verify against an independently trusted revision record too. All clear files, including PDF metadata, exclude credentials, recovery codes, private keys, personal data and sensitive locations.

- Primary custody is Bitwarden with MFA. For fallback use two dedicated reputable USB devices A and B, preferably different manufacturers, 16–32 GB each, exFAT recommended. Never depend on filesystem permissions. Disconnect after use and store in physically independent protected locations outside repository records.
- Operator generates a unique phrase of at least seven independent uniform Diceware words, independent of the vault master password. Maintain a protected physical backup separate from both media, available without current devices or accounts. Enter only through age's private interactive prompt in an operator-only session.
- Outside Codex and recorded sessions, stream an allowlisted tar into age passphrase mode on an isolated trusted host. Include active, required historical and candidate identities plus only necessary account recovery, MFA and independent emergency materials. No plaintext tar on removable media. Check all exits before copying finalized ciphertext. Never expose real secrets to AI, Git/GitHub, logs, command arguments, environment, shell history or unprotected temporary files.
- Starting without production, phone, computer or vault, obtain clean equipment, independently verified tools and one medium plus physical phrase. Verify kit revision and checksums, unlock and validate privately, recover required storage read access and matching key, then verify a known synthetic challenge per ID automatically. Reject dependencies on email, DNS, MFA or tool downloads whose only unlock is inside the unavailable service. Test actual account recovery separately under authorization. Repeat from clean state for the other medium and independently through Bitwarden.
- Every six months and after critical credential, MFA, key or procedure changes, review dependencies and documentation, check both media for readability and repeat decryption including historical keys. Rebuild on changes. Keep previous working copies until both replacements pass, using additional protected media if necessary. A failed copy triggers replacement and retest.

## Key lifecycle (ENC-06–07 · RK-D06–07)

Maintain an independently recoverable, change-controlled public registry binding each immutable ID (for example `myway-backup-key-001`) to its full actual recipient, state, effective UTC dates, approval and custody evidence references. Never recycle IDs. No real binding exists in this design.

- **PREPARED** — operator generates privately, derives the recipient and independently re-derives from retrieved custody copies. Compare full values and verify challenges. No routine encryption.
- **ACTIVE** — owner approves only after all three paths pass. Switch the reviewed production public binding atomically. Plan annual replacement with a newly verified ID.
- **RETIRED** — decrypt history only. Retain across all paths while any dependent version, delayed expiry, held object or current/referenced release remains. A 90-day DB tier is no deletion rule. No automatic destruction or historical re-encryption.
- **COMPROMISED** — on suspicion immediately suspend affected use, quarantine pending outputs, assess exposure window and affected archives, preserve evidence and review related credentials, vault and kit access. Revoke exposed access, replace affected materials and activate only a separately verified replacement. Restrict surviving historical recovery to reviewed isolation. Record coverage gaps and escalate potential disclosure. Rotation cannot protect stolen ciphertext retroactively.

## Threats and remaining exposure

| Event | Control and residual risk |
|---|---|
| Storage credential theft or substitution | Ciphertext and split privileges limit disclosure. Deletion, denial, rollback and forged uploads remain possible. Anyone with a public key can encrypt. Neither age nor unkeyed SHA-256 authenticates backup origin. |
| Production compromise or total loss | Independent copies protect historical key access. A hostile host can read live plaintext, redirect future encryption or falsify evidence. Provider images are outside this logical encryption boundary. |
| Device loss, vault outage or failed medium | Test A and B independently. Shared phrase loss, correlated damage, obsolete tools and inaccessible account recovery can still block recovery. |
| Secret disclosure or key substitution | Independent binding checks, custody controls and incident response limit future exposure. Copied secrets cannot be recalled. Classic X25519 also retains long-term quantum risk. |
| Wrong key, corruption or truncation | Fail closed and select another trusted version. Integrity checks cannot recreate lost data. |
| Unauthorized recovery access | Restrict operators, disable unnecessary network access and recording, audit access and outcomes, automate comparisons and tear down the workspace. A privileged administrator can still read decrypted contents. |
