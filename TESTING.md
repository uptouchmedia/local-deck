# Verification on macOS

Use Node 24, pnpm 11.25.0 and an interactive macOS session with access to ps and lsof. Install with `pnpm install --frozen-lockfile` and `pnpm exec install-electron`.

- `pnpm run test:full` checks lint, formatting, core services, a temporary Next.js app, TypeScript, Vite and Electron. Only the fixture's native picker and command approval are automated. The harness creates a separate profile, prints its screenshot directory and exercises the 900 × 620 window. Expected rejected IPC calls can appear in the console.
- `pnpm test` alone skips Next.js unless DECK_NEXT points to the dedicated sample defined in tests/full.cjs. Never use a personal project for this variable. `pnpm test:desktop` without that variable runs only the basic application and IPC checks.
- `pnpm audit` checks the full dependency tree, including Electron Builder. `pnpm audit --prod` has narrower coverage because the renderer and Electron are build dependencies.
- `pnpm package` creates and verifies an ad-hoc signed bundle in the versioned release directory. Quit that version before rebuilding it.

Tests use temporary directories and OS-assigned ports. A competing listener can still take a port after allocation. If that happens, rerun with a fresh fixture and leave other servers alone. A failing shutdown test should be investigated using only its own temporary process identities.
