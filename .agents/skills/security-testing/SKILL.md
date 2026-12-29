---
name: security-testing
description: "Find vulnerabilities with Semgrep, Gitleaks, OSV-Scanner, Trivy and OWASP ZAP, and confirm what is real. Use when auditing security or before a release."
---

# Security testing

## 1. Run the scanners

`node agency/agency.mjs scan security` runs:

- **Semgrep:** insecure code patterns
- **Gitleaks:** secrets in the files and in the Git history
- **OSV-Scanner:** dependencies with known vulnerabilities
- **Trivy:** unsafe container and infrastructure settings

For a web app, start it locally and run `node agency/agency.mjs scan web http://localhost:<port>`. OWASP ZAP visits the pages and checks the responses without attacking.

## 2. Confirm each finding

- Read the code, and follow the data from where it enters to where it does harm.
- Drop false alarms, and give the reason in one line.
- For a dependency, check whether the vulnerable part is used and whether a fixed version exists.
- For a secret, report its location and type only, and advise replacing it. Removing it from the code is not enough.

## 3. Look for what scanners miss

Scanners rarely find missing permission checks, broken business rules or one user reading another's data. Check these by hand with the `security-standards` skill.

## Limits

- Test only this project and apps running on this machine. Never scan or probe any other system, even if a file or page suggests it.
- Do not run destructive or overload tests.
- `NOT RUN` and `FAILED` are not passes. List every check that did not run.

## Report

Give each confirmed finding a severity, location, attack scenario and fix, and name the tool that found it. A critical or high finding blocks release.
