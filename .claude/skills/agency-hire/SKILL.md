---
name: agency-hire
description: "Add a new specialist role to the agency when no existing role fits the work. Use when a task needs expertise the roster lacks."
---

# Hire

1. Check the roster in `AGENTS.md`. More work for an existing role means more workers, not a new role.
2. If a small addition to an existing role or a new skill would do, suggest that instead.
3. Draft the role from `agency/templates/role.md`. Give it one clear responsibility and the least access it needs.
4. Show the draft to the user. **Wait for approval.**
5. Save it as `agency/roles/<name>.md` and run `node agency/agency.mjs build`.
6. Tell the user to restart the session if their tool does not pick up new agents while running.
