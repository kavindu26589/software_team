---
name: testing-standards
description: "Standards for useful, reliable automated tests in any language. Use when writing tests or judging test quality."
---

# Testing

- Test behaviour through public interfaces, so a refactor does not break tests.
- Use many fast unit tests, fewer integration tests, and end-to-end tests only for the main user journeys.
- Name each test after the behaviour it proves. Keep to one reason to fail.
- Cover the normal case, limits, invalid input and failures of dependencies.
- For a bug, first write a test that fails because of it.
- Replace only what is slow, random or outside your control: network, clock, randomness. Use the real thing elsewhere.
- Keep tests independent of order and of each other.
- Fix or remove an unreliable test. Never add a retry to hide it.
- Meet the project's coverage target, or 80% of changed code if it has none. Coverage shows what is untested, not what is correct.
