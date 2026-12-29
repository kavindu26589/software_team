---
name: git-workflow
description: "Standards for branches, commits and pull requests. Use when committing, pushing or opening a pull request."
---

# Git

- Commit or push only when the user asks.
- Follow the project's existing branch and commit style. Otherwise use a branch such as `feat/<topic>` or `fix/<topic>`, and Conventional Commits: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `ci:`, `chore:`.
- One purpose per commit. Explain why in the body when it is not obvious.
- Look at the full diff before committing. Stage files by name; leave out secrets, build output and unrelated changes.
- Never push to `main` or `master`, never force-push, and never skip hooks.
- Only the delivery manager commits, because all workers share one folder.
- A pull request says what changed, why, how it was tested, and what reviewers should look at.
