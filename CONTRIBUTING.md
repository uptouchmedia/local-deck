# Contributing

Start from main and keep changes focused. Use strict TypeScript, pnpm and the existing service boundaries. Include a regression test for every bug fix. Keep detection static and avoid adding generic IPC access to files or shell commands.

Run `pnpm format`, `pnpm run test:full`, both dependency audits and `pnpm package` before submission. Commit the lockfile with dependency changes. Review the staged diff for credentials, local paths, databases and generated output. Document changes to startup behavior, storage or permissions in the README and changelog.

The macOS workflow runs on pull requests and pushes to main with read-only repository permissions.
