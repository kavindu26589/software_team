---
name: agency-board
description: "Use the shared team board and dashboard to see what other agents are doing, claim tasks, post decisions and hand work over. Use whenever working on an agency job."
---

# Board

One board per job, in `work/<job>/board.json`. The commands lock it, so agents can update it at the same time. Every update also rebuilds the two shared dashboards:

- `work/dashboard.html` for people: open it in a browser, and it refreshes itself
- `work/DASHBOARD.md` for agents: every job in one file

## Commands

Run each on its own from the project folder, as `node agency/agency.mjs <command>`:

- `show [job]`: tasks, workers, owned files, messages, decisions and handoffs
- `next <job>`: tasks that can start now
- `start <job> <task> --by <name>`: claim a task; refused if it is taken, still waiting, or its files are in use
- `done <job> <task> "<handoff>"`: finish, and tell the others what changed
- `block <job> <task> "<reason>"`: stop, and explain why; `start` resumes it
- `post <job> progress "<text>" --by <name>`: say what is done and what is next
- `ask <job> "<question>" --to <name> --by <name>`: ask a teammate who is working now, and wait up to 90 seconds for the reply
- `inbox <job> --by <name>`: read new messages
- `post <job> message "<text>" --to <name|all> --by <name>`: ask, answer or warn a teammate
- `post <job> decision|note "<text>" --by <name>`: record something for the whole team
- `serve`: live dashboard of every project, for people. It keeps running, so do not run it as part of a task.
- `job <job> "<title>"` and `plan <job> <plan.json>`: used by the delivery manager

## Good messages

Say what you need or what changed, and why it matters to the reader:

> The list endpoint returns amounts in cents, not dollars. Please divide by 100 before showing them.

## A good handoff

Write what the next person needs, not a diary:

> Added `POST /orders` in `src/orders/routes.ts`. Returns 201 with `{ id }`, or 422 with `{ errors }`. Tests pass. Not done: rate limiting.

Never put secrets or personal data on the board.
