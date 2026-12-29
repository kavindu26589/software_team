---
name: accessibility
description: "Accessibility standards for web and mobile interfaces, based on WCAG 2.2 level AA. Use when designing, building or reviewing an interface."
---

# Accessibility

- Use native elements first: a `button` for actions, an `a` for links, a `label` for every field.
- Make everything work by keyboard, in a sensible order, with a visible focus and no traps.
- Keep contrast at 4.5:1 for text, and 3:1 for large text, icons and control borders.
- Never use colour alone to give information.
- Give images useful alternative text, or an empty one when they are decoration.
- Use headings and landmarks in order.
- Link error messages to their field, and announce changes that appear without a page load.
- When a dialog opens, move focus into it. When it closes, return focus.
- Support 200% text size, reflow at 320 pixels wide, and touch targets of at least 24 by 24 pixels.
- Respect the reduced motion setting.

Run an automated checker if the project has one, then go through the main flow by keyboard. Automated checks find only part of the problems.
