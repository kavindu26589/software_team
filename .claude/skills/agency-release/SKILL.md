---
name: agency-release
description: "Prepare a release with checks, version, changelog, deployment steps and a rollback plan. Use only when the user asks to release or deploy."
---

# Release

1. Confirm the target version and environment with the user.
2. Check that the work is committed and all checks pass. Run `node agency/agency.mjs scan quality` and `node agency/agency.mjs scan security`; no critical or high finding may be open.
3. Start `devops-engineer` for deployment and rollback steps, and `docs-writer` for the changelog, in parallel.
4. Choose the version by the project's own scheme, or semantic versioning if there is none.
5. Show the user the exact commands, their effects and the rollback plan. **Wait for approval.**
6. After approval, run only the approved steps, check the health of the result, and report it.
