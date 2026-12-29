---
name: api-design
description: "Standards for designing clear, stable HTTP, GraphQL, RPC and library interfaces. Use when creating or changing an interface other code depends on."
---

# API design

- Follow the style of the project's existing interfaces, even where you would choose differently.
- Design from the caller's task, and write an example call first.
- Use consistent names, and one format for dates, money and identifiers.
- Validate input, and return errors with a stable code, a clear message and the field at fault. Never expose internals.
- For HTTP, use methods and status codes with their standard meaning.
- Limit every list with pagination, and set limits on size and rate.
- Make operations that create or charge safe to retry.
- Check permission on the specific record, not only that the user is signed in.
- Add fields rather than changing or removing them. A breaking change needs a new version and a migration path.
- Keep the schema or reference in the repository, and update it with the code.
