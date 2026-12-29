---
name: code-quality
description: "Measure and improve code quality with SonarQube: run the analysis, read the quality gate and fix issues. Use when reviewing code or before a change is called done."
---

# Code quality with SonarQube

Run the project's own formatter, linter and type checker first. Then run:

`node agency/agency.mjs scan quality`

It analyses the project, waits for the quality gate and lists the open issues with file and line.

## Act on the result

- **Fix:** a failed quality gate, and every BLOCKER, HIGH, CRITICAL or MAJOR issue in changed code.
- **Fix when cheap:** the remaining issues in changed code.
- **Report only:** issues in code this work did not touch.
- Check each issue in the code before changing it. If it is wrong, explain why; never hide it with a suppression comment to pass the gate.
- Run the scan again after fixing.

`NOT RUN` is not a pass. Say in your report that SonarQube was not used, and why. Do not ask for, print or store the token.

## Setup, done once by the user

1. Use SonarQube Cloud, or start a private local server: `docker compose -f agency/config/sonarqube.compose.yml up -d`, then open `http://localhost:9000`.
2. Create a user token under My Account, Security.
3. Set `SONARQUBE_URL` and `SONARQUBE_TOKEN` as environment variables, plus `SONARQUBE_ORG` for SonarQube Cloud. Restart the coding tool.
