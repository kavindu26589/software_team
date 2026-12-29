---
name: agency-incident
description: "Respond to an outage, data problem or security incident in a live system. Use when users are affected right now."
---

# Incident

1. Record what is failing, since when, who is affected and what changed recently.
2. Open a job, and post every finding and action so the team shares one timeline.
3. Start `reliability-engineer` to restore service and `debugger` to find the cause, in parallel. Add `security-auditor` if an attack or leak is possible.
4. Prefer the safest reversible step, such as a rollback. **The user approves every live change.**
5. Confirm recovery with measurements.
6. Afterwards, write a report without blame: timeline, cause, effect, and actions to prevent it happening again.
