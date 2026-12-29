---
name: browser-testing
description: "Test web apps in a real browser with Playwright, and check accessibility, performance and load. Use when testing any web page, form or user journey."
---

# Browser testing

Start the app locally first, and stop it when you finish.

## 1. Explore with the Playwright tools

Use the `playwright` MCP server to open the app as a user would. Go through each acceptance criterion:

- Complete the main journey, then try empty, invalid and very long input.
- Repeat it using only the keyboard.
- Repeat it at 320 pixels wide.
- Look for console errors and failed requests.
- Take a screenshot when something looks wrong.

If the server is not available, go straight to step 2 and say so.

## 2. Keep the important checks as tests

Write the main journeys with `@playwright/test`, in the project's test folder.

- If the project has no browser tests, add `@playwright/test` as a development dependency only when your task includes it.
- Find elements by role, label or visible text, not by CSS class.
- Use assertions that wait, such as `await expect(locator).toBeVisible()`. Never use fixed delays.
- Give each test its own data.
- Check accessibility in the same tests with `@axe-core/playwright`.
- Run them with `npx playwright test`. The first time, run `npx playwright install chromium`.

For Python, Java or .NET projects, use Playwright for that language.

## 3. Measure the page

Run `node agency/agency.mjs scan web http://localhost:<port>`. Lighthouse reports accessibility, performance and best practices, and OWASP ZAP reports security problems. Scores below 90 need a fix or an explanation.

## 4. Test load when speed matters

If a criterion mentions speed or number of users, write a short `k6` script with thresholds and run it with `k6 run <script>`. Test only a local app or a test system the user named.

## Report

List each criterion as pass, fail or not tested, which browser you used, and the evidence. Automated accessibility checks do not replace the keyboard check.
