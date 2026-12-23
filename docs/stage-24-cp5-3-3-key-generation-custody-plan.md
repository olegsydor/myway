# CP5.3.3 · Key generation and custody implementation plan

2026-12-13 · **Awaiting operator approval. No key generated.** Follow the [approved architecture](stage-24-cp5-3-1-encryption-architecture.md) and [tooling limits](stage-24-cp5-3-2-final-report.md). Real operations belong exclusively to the operator outside AI sessions.

> Historical status. The entry above records the plan on 13 December. The [21 December custody record](stage-24-cp5-key-custody.md) subsequently records an ACTIVE identity, separate Bitwarden and USB A recovery checks, and a production restore. The [CP5 acceptance report](stage-24-cp5-acceptance.md) confirms the completed restore and independent custody routes. The custody record treats a second medium as optional. Its USB readback was tested on the same Mac, which does not establish the independent-device test proposed in the earlier tooling record. These outcomes describe the implemented scope and leave the original approval state intact.

## Entry checks

1. Owner accepts CP5.3.2 scope and explicitly authorizes one PREPARED identity. Select the operator, reviewer, proposed unused stable ID and independently protected registry. Check uniqueness against active, historical and pending records. No ID is reserved by this plan.
2. Operator confirms MFA-protected Bitwarden access, emergency account recovery prerequisites and availability of independent media and passphrase backup arrangements for the next checkpoint. Review dependencies without disclosing them. Stop if a required access route depends solely on production or the kit it must unlock.
3. On trusted isolated equipment verify the pinned tools against independently retained evidence. Rehearse the full flow with a disposable identity and harmless challenge. Use private encrypted or memory-backed working storage, restrictive access and protected terminal. Disable recording, tracing, sync, clipboard history, core dumps and uncontrolled swap. No production connection.

## Operator-only execution after approval

1. Generate once with the verified keygen, explicit `-pq=false` and protected new output destination. Never display, paste into chat, log or pass the private identity through arguments, environment or shell history. Stop on unexpected output, permissions or profile.
2. Derive the full native public recipient with `age-keygen -y`. Independently compare the complete public value and profile. Register the immutable ID, recipient, PREPARED state, UTC time and review reference in change-controlled non-secret records. Do not publish it to production.
3. Store the identity in an approved restricted Bitwarden item via an operator-controlled secure transfer. Keep the isolated generator offline. Use a separately trusted vault endpoint for necessary authenticated sync. Never create an unprotected export. Retain protected original custody until replacement recovery paths have passed.
4. Encrypt a synthetic challenge with the public binding. In a clean session retrieve the vault copy alone, rederive and compare the entire recipient and decrypt the challenge to an automated digest comparison. Require successful exits and matching bytes. Exclude cached originals from this test.
5. Record only UTC, ID, tool profile, control outcomes, approval and opaque evidence references. Review cleanup, remove disposable working copies and close sessions. File deletion cannot guarantee secure erasure. On mismatch or access failure keep the candidate inactive and investigate. On suspected exposure suspend use and follow compromise response.

## Exit and handoff

The reviewer requires explicit evidence of unique binding, successful vault retrieval and recovery, protected custody and sanitized cleanup. A missing result blocks acceptance. Stop at PREPARED. CP5.3.4 must build and verify USB A and B separately. CP5.3.5 must validate all paths before an independent owner activation decision. Preserve historical keys. Production installation and independent-device recovery remain separately tracked in the final report.
