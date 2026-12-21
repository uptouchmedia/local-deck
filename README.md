# LocalDeck

LocalDeck manages local development servers from a macOS desktop window. It runs offline without a service account or a separate backend. Your projects still need their own runtimes and installed dependencies.

## Open the app

Open `release/mac-arm64/LocalDeck.app` in Finder on this Mac. You can move the whole app bundle to Applications. The local build has an ad-hoc signature for Apple Silicon. Public distribution would require Developer ID signing and notarization.

1. Choose **Add Project**, select a project folder, and review the detected values. If the folder has no manifest, enter a name, framework, command and port manually. Use **Browse** to detect another directory.
2. Choose **Save project**. The native approval sheet shows the command LocalDeck will run. Only approve trusted projects. A project's scripts run with your user permissions and can change files or access the network.
3. Choose **Start**. Open the project for its listening port, PID, uptime, logs and process tree. **Open** uses the detected port with the configured scheme, host, path and query.
4. To move a running server, open its **Settings**, change **Configured port**, and choose **Save & restart**. **Save changes** alone applies startup changes on the next launch. LocalDeck never rewrites project source, package scripts or environment files.
5. Use **Stop** for normal shutdown. If a process ignores termination, use **More actions → Force Kill** and confirm. Removing a stopped project deletes its registration only.

**Running Processes** groups information by listener, so one PID may appear on multiple rows. **Ports** orders these rows by port. Select a name or port to see the working directory, register a detected server, or associate it with a project. Manual associations last for the current listener. External stop requires confirmation and targets only the selected PID. A parent watcher may restart it.

**Settings** controls the browser application, polling interval, view and quit policy. Closing the window quits LocalDeck. By default it tries to stop managed projects. If a server refuses to exit, you can force it to stop or select **Leave projects running**. A detached helper continues draining output in that mode. On relaunch the app scans again and treats surviving servers as external. It never restores control from an old PID.

| Shortcut | Action |
| --- | --- |
| ⌘N | Add project |
| ⌘K or ⌘F | Focus the visible search field |
| ⌘1 through ⌘5 | Select a sidebar page |
| ⌘R | Refresh listeners |
| ⌘, | Open settings |
| Escape | Close a dialog or leave project details |
| Enter or Shift+Enter in log search | Next or previous match |

## Development

Use macOS, Node.js 24 and pnpm 11. The build was tested with Node 24.22.1 and pnpm 11.25.0. From the LocalDeck directory run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm exec install-electron
pnpm dev
```

The first install needs internet access. The development command type-checks, compiles the Electron files, builds the Vite renderer and launches Electron. Rerun it after source edits. Use `pnpm start` to launch an existing build. Quit a running copy first because LocalDeck enforces one instance per profile.

| Command | Purpose |
| --- | --- |
| `pnpm check` | Strict renderer and desktop type checks |
| `pnpm test` | Compile the helper and run the macOS service suite with real temporary servers |
| `pnpm test:desktop` | Build and open a temporary Electron profile, capture screenshots, then exit |
| `pnpm build` | Build production files in dist and out |
| `pnpm package` | Build a native app directory with Electron Builder, ad-hoc sign it and verify the signature |
| `pnpm format` | Format the source with Prettier |

### Reproduce the Next.js workflow

The optional Next.js service and desktop cases require ports 3000 and 3005 to be available. Use a disposable sample only. The desktop harness supplies the test directory and approves its own expected command in place of native sheets. It exercises the actual renderer, preload, database, OS process launch and port detection. Its temporary profile path is printed in the console.

```sh
export DECK_NEXT="$(mktemp -d /private/tmp/localdeck-next.XXXXXX)"
export NEXT_TELEMETRY_DISABLED=1
mkdir "$DECK_NEXT/pages"
echo 'export default function Home(){return <h1>LocalDeck integration</h1>}' > "$DECK_NEXT/pages/index.js"
echo '{"name":"deck-integration","private":true,"scripts":{"dev":"next dev --webpack"},"dependencies":{"next":"^16","react":"^19","react-dom":"^19"}}' > "$DECK_NEXT/package.json"
pnpm --dir "$DECK_NEXT" install --ignore-scripts
pnpm test
pnpm test:desktop
```

Without DECK_NEXT the Next.js service case is skipped. The remaining cases cover persistence, duplicate detection, safe removal, URL validation, bounded logs, external discovery and termination, simultaneous servers, port conflicts, restart, force kill, unexpected exit, failure recovery, actual vs configured port and detached output.

## Architecture and storage

- **desktop/main.ts** owns the app lifecycle, native dialogs, browser opening, IPC frame checks and Zod validation. **desktop/preload.ts** exposes a fixed typed request and event interface to a sandboxed renderer with context isolation and no Node integration.
- **desktop/services** contains the project registry, detector, settings, database, port strategies, log buffer, process manager and discovery service. macOS process inspection and signaling live in **macos.ts**. **desktop/runner.ts** runs in a dedicated group and relays stdout and stderr over IPC.
- **shared** contains the contracts and loopback URL validator. **src** contains React, Zustand, Tailwind, shadcn-style Radix controls, Lucide and the lazy-loaded xterm.js viewer.
- **migrations/001.sql** initializes the projects and preferences tables. Drizzle uses Node's built-in SQLite through its SQLite proxy driver. The database lives at `~/Library/Application Support/LocalDeck/localdeck.sqlite`. Close the app before copying it for a backup. Commands and paths are stored locally in plain text. Keep secrets out of commands.
- The viewer retains up to 2,000 output chunks or 512 Ki characters per project in memory, with up to 5,000 terminal scrollback lines. Timestamps mark output chunks. Logs are session-only. External output cannot be recovered from another terminal.

## Detection and limitations

- Detection reads package.json, common lockfiles, selected config and entry-point text without evaluating them. It recognizes Next.js, React with Vite, Vite, Vue, Nuxt, Angular, NestJS, Express and Node.js. It prefers a declared package manager, then pnpm, Yarn or Bun lockfiles, then npm. Scripts are suggested in dev, start:dev, serve, start order. Dynamic config, monorepos and custom wrappers may need manual values.
- LocalDeck reads the login shell PATH and checks common nvm, fnm, Volta, Bun, Homebrew, mise, asdf and pnpm locations. A locally installed Codex desktop runtime is also checked last for pnpm. It does not install project tools or switch Node versions per project.
- Standard Next.js, Vite, Vue, Angular and Nuxt commands receive a port flag. All commands receive PORT. For custom commands use a template such as `node server.js --listen {port}`. Express, NestJS and generic Node servers must implement the chosen flag or read PORT. A hardcoded port can override the request. Only local HTTP and HTTPS links on localhost, 127.0.0.1 and [::1] are supported.
- Readiness means an owned TCP socket is listening. It does not guarantee a successful page build. If multiple ports appear, LocalDeck prefers the configured port, then the first non-debug listener. Check **Processes** to see individual ports.
- The macOS adapter inspects user-visible TCP listeners with lsof and process metadata with ps. It uses process group membership and observed descendants for managed ownership. Before signaling, it rechecks PID, user, start time, group and executable. Privileged or unknown services remain protected. Some directories and listeners may be hidden by macOS. Rapidly daemonizing programs that leave their group before a scan may escape tracking. Use foreground dev commands.
- The first build targets macOS only. An external server is automatically matched by a recognized runtime and the registered working directory. Shared directories, nonstandard runtimes and parent watchers can require manual association. The process list is not a complete system task manager.
# local-deck
