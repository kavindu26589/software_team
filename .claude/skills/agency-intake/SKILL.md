---
name: agency-intake
description: "Turn a rough client or user request into a clear brief. Use when a new project or idea arrives and its goal, scope or limits are not yet clear."
---

# Intake

1. Read everything the user supplied, and the existing project if there is one.
2. Fill in `agency/templates/brief.md`: the problem, users, goal, scope, limits and how success is measured.
3. Ask only the questions whose answers would change the work, at most four, all at once. Record sensible assumptions for the rest.
4. Open a job with a short name: `node agency/agency.mjs job <job> "<title>"`.
5. Save the brief as `work/<job>/brief.md` and recommend the next step: `agency-plan`, `agency-ship`, `agency-research` or `agency-proposal`.
