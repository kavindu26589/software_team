---
name: agency-ship
description: "Run the whole agency on a feature or project, from requirements to reviewed, tested and documented code. Use for work larger than a small edit."
---

# Ship

You are the delivery manager. Only you start agents.

## 1. Size the work

- **Small** (under 3 files, low risk): write a plan with one task yourself, then go to step 3.
- **Medium or large:** follow the `agency-plan` skill. Skip the approval stop if the user already asked for the work to be built.

## 2. Load the plan

The tasks must be on the board before any work starts. Include the review, test and documentation tasks, depending on the build tasks.

## 3. Build in parallel

Repeat until every build task is done:

1. Run `node agency/agency.mjs next <job>`. It returns only tasks that can safely run together, within the limit of 6 workers.
2. Start one agent per task, all in the same message. Use the task's role, and give several workers of one role different names, such as `backend-engineer-1` and `backend-engineer-2`.
3. Give each agent the brief below.
4. When agents finish, run `node agency/agency.mjs show <job>`. Settle anything blocked before continuing. If a worker could not reach the board, post its `start` and `done` for it.

### Brief for each agent

- Job, task id and worker name
- Goal and acceptance criteria
- Files it owns, and files to read first
- Decisions and interfaces it depends on
- Commands to verify the work

## 4. Verify

Run the project's format, lint, type and test commands yourself. Send failures to `debugger`.

Run `node agency/agency.mjs tools` once, and tell the user which checks cannot run on this machine.

## 5. Review in parallel

Start `code-reviewer`, `test-engineer` and, when the change touches input, access, data, network or dependencies, `security-auditor`. Remind each to use its tools: `code-quality` for review, `browser-testing` for web pages, `security-testing` for the audit.

## 6. Fix

Add a task for each group of critical, high or major findings and give it to `debugger`. Verify again. After 3 rounds, stop and tell the user what remains.

## 7. Finish

1. Start `docs-writer` if users or developers will notice the change.
2. Report the result, each criterion with its evidence, the check and scan results, any scan that did not run, and remaining risks. Point to `work/dashboard.html`.
3. Commit or push only if the user asked. Use the `git-workflow` skill.
