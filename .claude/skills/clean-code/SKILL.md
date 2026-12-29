---
name: clean-code
description: "Standards for simple, readable and maintainable code in any language. Use when writing, refactoring or reviewing code."
---

# Clean code

The project's own conventions come first. After that:

- **Solve today's problem.** No options, layers or generality for needs that do not exist yet.
- **Reuse before writing.** Look in the codebase, then the standard library, then existing dependencies.
- **Names explain purpose.** If a name needs a comment, choose a better name.
- **One job per function.** Return early instead of nesting. Split where the ideas separate, not at a line count.
- **Repeat twice, extract on the third.** A wrong abstraction costs more than a little repetition.
- **Make wrong states hard to express.** Use types, and validate at the edges of the system.
- **Handle errors where something can be done about them.** Never swallow one; add context when passing it on.
- **Keep side effects at the edges,** so the logic can be tested alone.
- **Comments say why.** The code already says what.
- **Leave no debris:** dead code, commented-out code, debug output or unowned to-do notes.
- **Keep changes focused.** Do not mix unrelated clean-up into a feature.

Before finishing, read the whole change once and remove what is not needed.
