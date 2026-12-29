---
name: agency-plan
description: "Produce requirements, a design and a parallel task plan without writing product code. Use when the user wants to approve an approach before building."
---

# Plan

1. **Job:** if there is none, open it with `node agency/agency.mjs job <job> "<title>"`.
2. **Requirements:** start `product-manager`. Ask the user about anything that blocks the work.
3. **Design:** start `architect`. Add `ux-designer` when there is a new interface. For separate components, run one architect for each in parallel.
4. **Tasks:** start `planner` with the requirements and design.
5. **Challenge the plan** (medium and large work): start `test-engineer` and one engineer who would build it. Each looks for wrong assumptions, missing cases and simpler options, and sends them to `architect` as messages. Start `architect` again to answer each one: change the design or explain why not.
6. Save the results as `work/<job>/spec.md` and `work/<job>/plan.json`.
7. Load the tasks: `node agency/agency.mjs plan <job> work/<job>/plan.json`. If it reports shared files, have the planner correct the plan. Never bypass the check.
8. Post the main design choices with `node agency/agency.mjs post <job> decision "<text>"`, each with its reason.
9. Give the user the scope, main decisions, tasks and risks, then stop for approval.
