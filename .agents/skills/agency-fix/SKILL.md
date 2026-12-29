---
name: agency-fix
description: "Diagnose and fix a bug, failing test, build error or list of review findings. Use when something is broken."
---

# Fix

1. Collect the exact error, the steps to reproduce it and the expected result.
2. For one problem, start one `debugger`. For several unrelated problems, plan one task each with separate files, and run them in parallel as in `agency-ship`.
3. Require a test that fails before the fix and passes after it.
4. Run the wider test suite yourself.
5. Start `code-reviewer` if the fix changes shared code or more than one file.
6. Report the cause, the fix and the evidence.
