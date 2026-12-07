# Stage 24 — CP4.5.7.3 Server-side Session Invalidation

Repository documentation baseline `75b3c93000e901ad1dd36713905db1c72388fd21` on `master`. Accepted production application release `5180368da6cb815d9cc5ca8dda1db9054c25b2af`. Alembic head in the accepted release migration graph `a24b01e4b901`. The production origin was `https://mywaygraph.com` and registration remained disabled.

Production results below are operator-confirmed. Repository references describe source behavior at the deployed release. Documentation preparation and independent review did not verify the live production Alembic stamp or rerun production probes or application tests.

Technical acceptance date 2026-12-06.

## Test methodology

- Three independent browser sessions.
- A1 and A2: user ID 3.
- B1: user ID 4.
- Local session replay probe version `CP4573-1`.
- Probe requests restricted to `GET /api/auth/me` on the production HTTPS origin.
- Session token supplied through hidden interactive input.
- Session token retained in process memory.
- No session credentials printed, logged, or included in documentation.
- Positive control requires HTTP 200 and the expected authenticated identity.
- Revocation requires HTTP 401 with `session_expired`.
- The probe did not perform workspace writes. Normal authentication processing may update session activity timestamps.
- TLS verification remained enabled.

Source inspection confirmed that the session dependency checks revocation before account state and exempts `GET /api/auth/me` from CSRF. Logout revokes the current session. Password change, reset, block and deletion request revoke all affected account sessions. Unblock and cancellation leave revoked sessions revoked. [Session dependency](../app/dependencies/auth.py) · [Lifecycle routes](../app/routers/auth.py) · [Block and unblock](../app/commands/auth.py)

## Production acceptance matrix

| Scenario | Result |
|---|---|
| SI-01 — Logout and Session Replay | PASS |
| SI-02 — Independent Sessions | PASS |
| SI-03 — Password Change | PASS |
| SI-04 — Password Reset | PASS with documented procedural observations |
| SI-05 — Account Block | PASS |
| SI-06 — Account Unblock | PASS |
| SI-07 — Account Deletion Request | PASS |
| SI-08 — Deletion Cancellation | PASS |
| SI-09 — Final Session Isolation | PASS |

Overall functional acceptance: **9/9 PASS**.

## SI-01

- Original A1 and B1 sessions returned HTTP 200 before logout.
- Logout returned HTTP 204.
- Replaying A1's old token returned HTTP 401, `session_expired`.
- B1 remained HTTP 200.
- Fresh A1 login and authenticated identity confirmed.

## SI-02

- Independent Chrome profiles A1 and A2 authenticated as the same account.
- All three sessions returned HTTP 200 before logout.
- Logout A1 invalidated only A1.
- A2 and B1 remained HTTP 200.
- Fresh A1 login did not invalidate A2 or B1.

B1 control was re-established between SI-01 and SI-02 because the previous local probe entered an unrecoverable halted state. Continuity of the original control token across those two scenarios was not established.

## SI-03

- Both A sessions and B1 valid before password change.
- Password change completed successfully.
- Both previous A session tokens returned HTTP 401, `session_expired`.
- B1 remained HTTP 200.
- Old password rejected.
- New password accepted.

## SI-04

- Both A sessions and B1 valid before reset request.
- Actual password reset email received.
- All three sessions remained valid after the request.
- Password reset completion returned HTTP 204.
- Both original A session tokens returned HTTP 401, `session_expired`.
- B1 remained HTTP 200.
- Old password rejected.
- New password accepted.

Procedural observations:

- HTTP 202 for the reset request was not directly observed because Network recording was not available at that point.
- Delivery of the email and subsequent functional behavior were confirmed.
- A1 was accidentally tested with `control` instead of `after`.
- The actual server response was HTTP 401 with `session_expired`.
- Probe classified it as `INCONCLUSIVE / UNEXPECTED_RESPONSE` because the selected command expected HTTP 200.
- Subsequent `after` returned `INVALID_ORDER` without performing another HTTP request.
- Functional PASS is based on the observed HTTP response. The probe classification remains INCONCLUSIVE.

## SI-05

Administrative block of user 3:

`2026-12-06T19:54:09.702881+00:00`

- Both A sessions returned HTTP 401, `session_expired`.
- B1 remained HTTP 200.
- Login using the correct password returned HTTP 403.
- Response: `{"detail":"account_blocked"}`.
- UI displayed the expected blocked-account notification.

## SI-06

Administrative unblock of user 3:

`2026-12-06T20:00:52.510345+00:00`

- The same previously revoked A tokens remained invalid.
- Both returned HTTP 401, `session_expired`.
- B1 remained HTTP 200.
- Fresh login succeeded.
- Workspace data and layouts remained available.

No session resurrection was observed.

## SI-07

- Both A sessions and B1 valid before deletion request.
- `POST /api/auth/account/deletion` returned HTTP 200.
- Both old A tokens returned HTTP 401, `session_expired`.
- B1 remained HTTP 200.
- Login returned HTTP 403.
- Application response included:
  - `code: account_pending_deletion`
  - `deletion_due_at: 2027-01-05T20:08:17.724656+00:00`
  - `can_cancel: true`
- UI displayed the expected pending-deletion page and cancellation deadline.

Physical deletion was not executed.

## SI-08

- `POST /api/auth/account/deletion/cancel` returned HTTP 204.
- Previously revoked A1 and A2 tokens remained invalid.
- B1 remained HTTP 200.
- Login was required after cancellation.
- Fresh login succeeded.
- Graph, layouts, annotations, Account Settings, and Free plan were preserved.

No session resurrection was observed.

## SI-09

- Fresh A1 and existing B1 returned HTTP 200.
- `POST /api/auth/logout` returned HTTP 204.
- Old A1 token returned HTTP 401, `session_expired`.
- B1 remained HTTP 200.
- Final fresh A1 login returned HTTP 200.
- Both accounts' workspace availability, data preservation, and Free plan were operator-confirmed.
- Final B1 control returned HTTP 200.

## Local test environment observations

- Initial session-cookie copying included unwanted characters.
- An empty probe command caused an unrecoverable `halted` state.
- Local Python HTTPS verification initially failed.
- Python 3.10.5 with OpenSSL 1.1.1n had no configured default CA bundle and no installed certifi package.
- The official macOS Python certificate installation procedure resolved the issue.
- HTTPS verification subsequently succeeded without disabling TLS verification.
- Upgrading the local Python installation remains outside this checkpoint.
- The probe’s strict state machine is a test-tool usability limitation.

## Final state

- Account A: active, accessible, Free plan.
- Account B: active, accessible, Free plan.
- Neither account remains blocked or pending deletion.
- No functional application defect identified in the tested scenarios.
- No application code changes.
- No database migrations.
- No production configuration changes.
- No open functional blockers for this checkpoint.

Cleanup instructions were issued to terminate the local probes, clear the clipboard, and close the SSH connection. Completion of that cleanup was not independently confirmed.

## Evidence boundaries

Production acceptance demonstrates the behavior of the tested sessions and accounts under the specified operations. Broader authentication, concurrency, expiration and security scenarios were outside this acceptance.
