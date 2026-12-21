# LocalDeck implementation plan

The working directory is a collection of unrelated projects on Apple Silicon. Build in the new LocalDeck directory. Keep tests in temporary directories and never signal pre-existing listeners. Version one manages local development servers only.

## Design and contracts

* Vite bundles the offline React renderer. A sandboxed preload exposes a finite request map and typed change events. Electron main verifies the frame, input shapes and command permissions. Only saved project configurations can launch. Use native dialogs for picking folders and approving dangerous actions.
* ProjectConfig contains name, canonical directory, framework, package manager, command, port, local HTTP(S) URL and autoOpen. Project adds id. Runtime contains status, optional PID, actual port, start time and error. Listener contains PID, birth identity, executable name, working directory, port, classification and optional project id. Snapshot joins projects, runtime, listeners and Preferences. LogEntry contains timestamp, stream and text.
* SQLite in userData, versioned migrations and Drizzle queries. Projects have a primary key, unique directory and typed configuration columns. Preferences store view, recent project, poll interval, browser and quit policy. Never restore ownership from a saved PID.
* Detection reads bounded manifest, lockfiles and static config text only. Rank manifest packageManager, lockfiles and fallback npm, infer framework from dependencies and scripts, prefer dev scripts, extract explicit ports before framework defaults. Permit complete manual overrides.
* Serialize lifecycle changes per project. Validate directory, port and command. Resolve GUI PATH from the login shell and known manager locations. Start a new process group and capture both output streams with bounded history. Track group and descendants using macOS ps and lsof snapshots. Confirm readiness from an owned listener. Gracefully signal verified members, wait for exit and port release on restart, offer explicit force kill. Support leaving servers running without tying their output to the window. On relaunch rediscover as external.
* Isolate platform operations. Poll in batches, avoid overlapping scans. Match external development listeners by cwd and process evidence, never port alone. Recheck identity and ownership before any signal. Protect unknown services. Use framework flags, PORT and optional {port} templates without editing files.
* Challenges include PID reuse, shell environment differences, TCP races, stale snapshots, high log volume, missing permissions and framework-specific argument forwarding. Test with real local processes, including failure and conflicting port cases.

## Checklist

- [x] 1 Foundation — pnpm, Electron, strict TS, renderer shell, styling, SQLite, typed IPC.
- [x] 2 Projects — detection, picker, validated CRUD, dashboard, persistence.
- [x] 3 Lifecycle — launch, stop, restart, force, tree tracking, readiness, logs.
- [x] 4 Discovery — listeners, external actions, ports, conflicts, switching, browser.
- [x] 5 Verification — automated tests, temporary Next.js and external servers, desktop smoke test, visual review, docs and macOS build.

## Verification record

- All five service cases passed with the optional temporary Next.js fixture enabled. The HTTP test fetched real pages on 3000 and 3005, then verified port release.
- The Electron UI harness passed with a temporary SQLite profile. Reviewed the empty dashboard, detected form, running project card and live terminal.
- The packaged Apple Silicon app passed strict ad-hoc signature verification. Reopening the profile restored the saved project on 3005. A Finder-style launch resolved pnpm, the browser request returned HTTP 200 in the live log, and Stop released the port.
- Fixed the environment fallback, duplicate shutdown cleanup, terminal warning colors and local signing during verification. Scope and remaining platform limitations are documented in README.md.
