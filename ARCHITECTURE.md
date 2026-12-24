# LocalDeck architecture

The renderer requests an initial snapshot over the sandboxed bridge. Later events carry changed sections of the snapshot. Poll timestamps alone do not trigger rendering. Zustand holds the current snapshot and navigation state. Uptime labels share a single clock.

## Ownership and lifecycle

1. The main process validates the saved directory and configured port. It starts a detached Node helper in its own group. The helper receives the approved command through IPC and drains both output pipes.
2. Each scan indexes process groups, children and listeners. The tree starts from previously verified identities. The managed runtime prefers its configured port, then a non-debug listener. A server can be listening before compilation finishes.
3. External listeners require an eligible runtime and matching directory. A unique configured-port match wins unless the user explicitly selected a listener. Manual links expire with the listener. System and unknown processes stay protected.
4. Stop rechecks identities, then signals new descendants during the grace period. Timeout leaves an actionable error. Restart waits for shutdown and port release. Force kill requires confirmation. External stop signals only the confirmed listener PID.
5. Session logs are bounded by chunk count and character count. The active viewer requests a history snapshot and receives incremental batches. Sequence numbers resolve overlap. The runner pauses both output streams during IPC backpressure and drains them after disconnect.

## Persistence and extension

The Drizzle adapter in `desktop/services/database.ts` sends statements to `desktop/sqlite-worker.ts`. The worker applies ordered SQL files using SQLite's user_version. Test a migration against both a new database and a previous version containing data. The worker and process helper ship outside the Electron archive.

Add framework rules in `shared/frameworks`. Keep OS calls in `desktop/services/macos.ts` and register IPC payloads in `shared/types.ts` and `desktop/contracts.ts`. Project detection reads bounded regular files without evaluating code.
