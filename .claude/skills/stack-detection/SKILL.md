---
name: stack-detection
description: "Find the language, framework, conventions and check commands of any project. Use before writing, testing or reviewing code in an unfamiliar project."
---

# Stack detection

1. **Instructions:** read `README`, `CONTRIBUTING`, `AGENTS.md` and the CI workflows. CI shows the commands that really matter.
2. **Manifests:** find the build and dependency files, for example `package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `pom.xml`, `build.gradle`, `*.csproj`, `composer.json`, `Gemfile`, `pubspec.yaml`, `mix.exs`, `Package.swift` or `CMakeLists.txt`. In a repository with several projects, use the nearest one.
3. **Versions:** use the versions in lock files and version files, not your memory.
4. **Tools:** find the project's formatter, linter, type checker, test runner and build command. Prefer its own scripts.
5. **Conventions:** read two or three similar files, and note structure, naming, error handling and test style.

Report the language and version, framework, package manager, the exact commands for each check, and the conventions to follow.

For a new project, choose the ecosystem's standard tools, and explain the choice of language. If the project is unclear or has no checks, say so and ask; do not add tools unasked.
