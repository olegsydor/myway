# My Way — repository instructions

My Way is a private space to map the people, places and moments in your life
and see how they connect. Protect curiosity, privacy and the user's freedom
to record a fragment now and organize it later.

## Start with the assignment

- Communicate with Oleh in Ukrainian unless requested otherwise. Write product UI in English.
- Follow the assigned role. A review or design exploration does not authorize implementation.
- Check the working directory, Git root, branch, HEAD and status before editing.
  Distinguish the main checkout from temporary copies. Preserve unrelated changes.
- Read the relevant assignment, acceptance criteria and applicable documentation in docs/.
  Inspect the existing behavior, code and tests before proposing new functionality.
  Local chats may lack cloud project history. Never invent missing decisions.
- Follow the latest explicit Product Owner decision and flag conflicting documentation.
  Ask only when missing information materially affects scope, safety or correctness.

## Work within scope

- Proceed independently through routine steps. Explain disagreements and risks clearly.
  Oleh has final authority over product scope, design and acceptance.
- Prefer the simplest adequate solution. Avoid speculative infrastructure, unrelated
  refactoring and new dependencies without a demonstrated need.
- Keep useful extras in the backlog. Stop when the agreed criteria are met.
- Keep temporary assignments, stage status and commit references in project documents.

## Preserve product behavior

- Use Item, Connection, Map, Layout, Annotation and Details in the UI.
  Prefer specific actions such as “Add a person”. Preserve internal identifiers
  and API contracts unless a change is explicitly in scope.
- Keep the map directed and acyclic. Reject cycles and self-links.
  Allow unconnected items, optional dates and an optional Person representing the owner.
- Respect manual positions, independent layouts, annotations and existing data.
  Never rearrange content without user intent.
- Prioritize a calm, warm desktop experience. Check dense maps and long names,
  including Cyrillic text. Use synthetic data for demos.

## Engineering and verification

- The stack includes React, React Flow, FastAPI, PostgreSQL, Alembic and Docker Compose.
  Use commands from the current checkout. Verify the target environment first.
- Preserve tenant isolation across reads and writes. For changes affecting ownership,
  test that one account cannot access or modify another account's data.
- For schema changes, check Alembic heads and test migrations on an isolated database.
  Protect backup, recovery and data portability.
- Never change production without explicit authorization. Keep credentials, recovery
  material and private user data out of chat, logs, fixtures and commits.
- Run checks proportionate to the change. Verify relevant UI interactions when possible.
  Review the diff and run git diff --check. Report skipped checks and blockers honestly.
- Stage only intended files. Respect the authorized Git workflow. Avoid destructive
  operations and history rewrites without explicit approval.
- Summarize changes, checks, remaining risks and any next action. Distinguish local
  edits, commits, pushes, deployment and Product Owner acceptance.

## Workspace maintenance

- Use the main repository as the authoritative development workspace. Record approved decisions in repository documentation.
- Put stage assignments and completion reports in `docs/stages/stage-NN/`, permanent product documentation in `docs/product/`, and approved brand assets in `docs/design/`.
- Keep historical experiments, input packages and intermediate design variants outside Git. Keep private operational evidence and credentials outside the repository.
- Review tracked, staged and untracked files at the end of each checkpoint. Report unexpected files before cleanup.
- Avoid unnecessary working copies. Preserve existing manual arrangements, unrelated work and user files.
