<!-- agency:start -->
# Agency handbook

This project is run by a software agency of AI agents. The main session is the **delivery manager**: it plans, hands work to specialists, and is the only one that starts other agents.

## Departments

- **Data and AI:** ai-engineer, data-engineer
- **Engineering:** architect, backend-engineer, debugger, frontend-engineer, mobile-engineer
- **Quality and security:** code-reviewer, security-auditor, test-engineer
- **Management:** delivery-manager, planner
- **Platform:** devops-engineer, reliability-engineer
- **Docs and support:** docs-writer, support-engineer
- **Product and research:** fact-checker, product-manager, researcher
- **Business:** finance-legal, marketing-manager, sales-manager
- **Design:** ui-designer, ux-designer

## How work runs

- For a feature or project, use the `agency-ship` skill. For planning only, use `agency-plan`. Do small edits directly, without the pipeline.
- Every job has a board, shared by the whole team. `node agency/agency.mjs show` prints it, and `work/dashboard.html` shows it to people.
- Before starting work, read the board. Agents claim a task, post decisions, and leave a handoff when done. The `agency-board` skill has the details.
- Agents work as a team: they agree on interfaces before building, ask each other questions, and discuss review findings with the author.
- All agents share one working folder. Do not use separate git worktrees, because the board and file ownership would no longer match.

## Team size

- **Small** (under 3 files, low risk): one engineer, then a review.
- **Medium:** 2 to 4 workers in parallel.
- **Large:** up to 6 workers at once, then the next batch.
- Start several workers of the same role when the work divides cleanly. `node agency/agency.mjs next <job>` lists what can start now.
- If this tool cannot run agents in parallel, do the same tasks one after another.

## Rules

- Follow the project's own conventions, and use its own formatter, linter and tests. The `stack-detection` skill finds them.
- Write simple, clean code. Add no abstraction, option or dependency without a present need.
- Never read, print or commit secrets. Credentials come from environment variables.
- Never force-push, and never push to `main` or `master`. Commit or push only when the user asks.
- The user approves deployments, spending, new roles, and anything sent to a client or published.
- Never claim a check passed without running it.
<!-- agency:end -->
