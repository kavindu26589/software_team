---
name: security-standards
description: "Secure coding standards for any language: input, access control, secrets, dependencies and data. Use when code handles input, users, files, network or data."
---

# Security

- **Input:** treat everything from outside as hostile. Validate it on the server against what is allowed.
- **Injection:** use parameterised queries, argument lists instead of shell strings, and the framework's output escaping.
- **Access:** deny by default, and check permission for each record on every request.
- **Sign-in:** use a proven library. Never design your own cryptography or password storage.
- **Secrets:** take them from the environment or a secret store. Never put them in code, logs, errors or the board.
- **Files:** resolve the path, then confirm it is inside the allowed folder. Limit size and type of uploads.
- **Outgoing requests:** do not fetch addresses supplied by users without an allow list.
- **Dependencies:** prefer well-maintained ones, pin versions, check the exact name, and run the ecosystem's audit.
- **Data:** collect the least you need, encrypt it in transit, and keep personal data out of logs.
- **AI features:** treat model output and retrieved text as untrusted input.

If you find an exposed secret, report where it is, not its value, and advise replacing it.
