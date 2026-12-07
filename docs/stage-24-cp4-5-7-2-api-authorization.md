# Stage 24 — CP4.5.7.2 API Authorization

Repository documentation baseline `75b3c93000e901ad1dd36713905db1c72388fd21` on `master`. Accepted production application release `5180368da6cb815d9cc5ca8dda1db9054c25b2af`. Alembic head in the accepted release migration graph `a24b01e4b901`. The production origin was `https://mywaygraph.com` and registration remained disabled.

Production results below are operator-confirmed. Repository references describe source behavior at the deployed release. Documentation preparation and independent review did not verify the live production Alembic stamp or rerun production probes or application tests.

Technical acceptance date 2026-12-05. Synthetic account A was user ID 3 and account B was user ID 4.

## Authorization architecture

- The session cookie resolves the authenticated user server-side. Graph, node, edge and layout operations use that user ID in owner-scoped queries. The client does not select the effective owner. [Session dependency](../app/dependencies/auth.py) · [Node router](../app/routers/nodes.py) · [Edge router](../app/routers/edges.py) · [Layout router](../app/routers/layouts.py)
- Release schema definitions and migrations define composite foreign keys for same-owner edge endpoints, layout positions and annotations. The runtime ACL migration and bootstrap definitions describe object grants for the shared `myway_runtime` role. The reviewed sources define no PostgreSQL row-level security policies, and the application enforces request-level tenant authorization. CP4.5.7.2 did not inspect the live production PostgreSQL catalog or directly exercise database constraints. The observed rejections came through the API. [Edge constraints](../alembic/versions/f15513a1e064_restrict_node_deletion_with_edges.py) · [Position constraints](../alembic/versions/c12a01e4b901_add_persistent_layouts.py) · [Annotation constraints](../alembic/versions/d15a01e4b901_add_layout_annotations.py) · [Runtime ACL migration](../alembic/versions/a24b01e4b901_runtime_acl.py) · [Database bootstrap](../deploy/init-db.sh)
- On routes using `get_current_user`, the authenticated-user dependency validates `X-CSRF-Token` against the session token, including for protected reads. `GET /api/auth/me` is exempt from that CSRF check and still requires a valid session. [Session dependency](../app/dependencies/auth.py#L11)
- For methods other than GET, HEAD and OPTIONS, the write middleware validates Origin and JSON Content-Type. It accepts valid pre-auth CSRF or, when the request carries a session cookie, a matching session CSRF token. Route-specific checks still apply. [Write middleware](../app/core/auth_middleware.py#L10)
- `POST /api/auth/account/deletion/cancel` specifically requires valid pre-auth CSRF in the handler. A matching session CSRF token alone does not satisfy that check. [Cancellation handler](../app/routers/auth.py#L213)
- Export, import and restore use the authenticated owner. Import requires an empty target workspace, and restore preview validates the document and reports eligibility. Replacement requires confirmation and uses the caller's workspace. [Export](../app/routers/data_export.py) · [Import and restore](../app/routers/data_import.py)

## Production acceptance

| Batch | Scope | Result |
|---|---|---|
| 1 | Identity, baseline, initial inventory, and positive controls | PASS |
| 2 | Unauthorized reads | 8/8 PASS |
| 3 | Unauthorized mutations | 16/16 PASS |
| 4 | Layout and annotation isolation | 8/8 PASS |
| 5 | Ownership spoofing and import/restore validation | 12/12 PASS |
| 6 | Fixture cleanup | 8/8 PASS |
| Final inventory | Remaining workspace inventory | 2/2 PASS |
| Adjusted baseline verification | Remaining workspace snapshot comparison | 2/2 PASS |

Main API probes: **44/44 PASS**.

The 44/44 total covers Batches 2–5 only. Batch 1, fixture cleanup, final inventory and adjusted baseline verification are supporting checks outside that total.

## Observed behavior

- Foreign node, edge, and layout access rejected with HTTP 404.
- Foreign mutation attempts rejected.
- Export with a foreign `user_id` query parameter still returned the caller's workspace.
- Cross-tenant edge endpoint references rejected.
- Foreign layout position and workspace updates rejected.
- Substitution of a foreign node ID in an owned layout snapshot rejected with HTTP 409.
- Missing-node references in restore preview and import payloads rejected with HTTP 422. Valid restore preview returned HTTP 200.
- Unconfirmed restore rejected with HTTP 400 and `restore_confirmation_required`.
- Unexpected `user_id` in layout positions payload rejected with HTTP 422.
- Node creation containing a foreign `user_id` created a node belonging to the authenticated caller, regardless of the supplied ID.

## Procedural exceptions

1. Batch 3 initially encountered an inconclusive helper result. The affected scenario was rerun successfully. The original cause was not conclusively established.
2. Batch 5 required correction of the local test helper's state transitions, recovery handling, and asynchronous execution protection.
3. Batch 6 initially failed helper preflight because protected GET requests lacked required CSRF handling. The helper also required correct JSON Content-Type handling for DELETE.
4. The corrected helper completed the cleanup successfully.
5. Initial final baseline comparison returned FAIL for both accounts because the original baseline had been captured after initial test fixture creation.
6. Adjusted baseline comparison excluded only the exact known test fixtures and their associated positions. Both comparisons returned true.
7. No production database or application code was changed to resolve these helper issues.

## Final baseline reconciliation

Account A removed fixtures:

- Node 59.
- Edge 53.
- Layout 26.
- Position of node 59 in layout 24.

Account B removed fixtures:

- Node 60.
- Edge 54.
- Layout 27.
- Position of node 60 in its associated existing layout, as established by the adjusted comparison.

Additional temporary nodes 61 and 62 were removed during cleanup.

Final inventories also passed 2/2. Each account retained six nodes, six edges and two layouts. The remaining snapshots matched according to the existing comparison function. A byte-level database comparison was outside this acceptance.

## Findings and limitations

- No unauthorized cross-tenant access was observed in the accepted scenarios.
- Low-severity API schema consistency issue: Node/Edge input models ignore certain unknown fields, while other endpoints reject them. Ownership spoofing did not succeed.
- Consistent strict input validation is deferred.
- Confirmed destructive restore with invalid data was not exercised in this production acceptance.
- Rejection before a write does not prove transactional rollback after a partial write.
- Database Tenant Integrity remains a separate pending checkpoint, CP4.5.7.4.
