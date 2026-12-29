---
name: agency-review
description: "Review a change, branch or folder for bugs, security problems and missing tests without editing anything. Use when the user wants a review or audit."
---

# Review

1. Identify the target: the user's choice, otherwise the uncommitted changes, otherwise the current branch compared with its base.
2. Start `code-reviewer` and `security-auditor` in parallel. Ask `test-engineer` for a coverage gap analysis, and tell it not to edit files.
3. Merge duplicate findings, and check each critical or high one in the code yourself.
4. Report the findings by severity, with file, line, effect and fix, then an overall verdict. Say what was not checked.
5. Offer to fix them with `agency-fix`. Do not edit anything now.
