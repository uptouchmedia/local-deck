import { useState } from "react";
import {
  ChevronRight,
  Copy,
  ExternalLink,
  FolderOpen,
  Plus,
  Square,
  Info as InfoIcon,
  Terminal,
  Server,
} from "lucide-react";
import { useDeck, call, run, go, set } from "./store";
import {
  Modal,
  Menu,
  Time,
  Web,
  Info,
  copy,
  rowUrl,
  type Choice,
} from "./components/common";
import { Button } from "./components/ui/button";
import type { Listener, Preferences as Prefs } from "../shared/types";
function Kind({ row }: { row: Listener }) {
  return (
    <span
      className={
        "text-xs rounded px-2 py-1 " +
        (row.kind === "Managed"
          ? "text-primary bg-primary/10"
          : row.kind === "External"
            ? "text-[#aeafff] bg-[#a6a8ff]/10"
            : "text-dim bg-muted")
      }
    >
      {row.kind === "Service" ? "Service" : row.kind}
    </span>
  );
}
function stop(row: Listener) {
  return run(() =>
    row.kind === "Managed" && row.projectId
      ? call("action", { op: "stop", id: row.projectId })
      : call("stopExternal", row.key),
  );
}
function register(row: Listener) {
  go("Projects");
  set({ form: row.key });
}
export function Listeners({
  preview = false,
  id,
}: {
  preview?: boolean;
  id?: string;
}) {
  const { page, data, search } = useDeck();
  const [type, filter] = useState("All");
  const { listeners, projects, scannedAt } = data!;
  const ports = page === "Ports";
  const name = (r: Listener) =>
    projects.find((p) => p.id === r.projectId)?.name;
  const rank = { Managed: 0, External: 1, Service: 2 };
  const rows = listeners
    .filter(
      (r) =>
        (!id || r.projectId === id) &&
        (type === "All" || type === r.kind) &&
        (id ||
          preview ||
          [r.port, r.pid, r.name, r.cwd, name(r), r.kind]
            .join(" ")
            .toLowerCase()
            .includes(search.toLowerCase())),
    )
    .sort((a, b) =>
      ports ? a.port - b.port : rank[a.kind] - rank[b.kind] || a.port - b.port,
    );
  const show = preview ? rows.slice(0, 4) : rows;
  return (
    <>
      {!preview && !id && (
        <div className="row mb-4">
          <p>
            {rows.length} listening endpoints ·{" "}
            {new Set(rows.map((r) => r.pid)).size} processes
          </p>
          <select
            aria-label="Filter ownership"
            value={type}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="All">All processes</option>
            <option>Managed</option>
            <option>External</option>
            <option value="Service">Services</option>
          </select>
        </div>
      )}
      <div className="panel overflow-x-auto">
        {!show.length ? (
          <p className="p-8 text-center">
            {scannedAt ? "No matching listeners" : "Scanning local TCP ports…"}
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                {[
                  ...(ports ? ["Port", "Process"] : ["Process", "Port"]),
                  "PID",
                  "Source",
                  ...(preview ? [] : ["Project"]),
                  "Uptime",
                  "",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {show.map((r) => {
                const details = () => set({ selected: r.key });
                const actions: Choice[] = [
                  ["Process details", <InfoIcon />, details],
                ];
                if (r.kind !== "Service") {
                  actions.push(
                    [
                      "Open in browser",
                      <ExternalLink />,
                      () => run(() => call("open", { key: r.key })),
                    ],
                    ["Copy URL", <Copy />, () => copy(rowUrl(r, projects))],
                  );
                  if (!r.projectId)
                    actions.push([
                      "Register as project",
                      <Plus />,
                      () => register(r),
                    ]);
                  actions.push(["Stop process", <Square />, () => stop(r)]);
                }
                const proc = (
                  <td key="name" className="max-w-[245px]">
                    <button
                      className="flex items-center gap-2.5 max-w-full text-left hover:text-primary"
                      onClick={details}
                    >
                      {r.kind === "Service" ? (
                        <Server className="text-dim shrink-0" size={15} />
                      ) : (
                        <Terminal size={16} className="text-primary shrink-0" />
                      )}
                      <span className="truncate">{r.name}</span>
                    </button>
                    {!preview && (
                      <p className="text-[11px] truncate mt-1" title={r.cwd}>
                        {r.cwd || "Directory unavailable"}
                      </p>
                    )}
                  </td>
                );
                const port = (
                  <td key="port">
                    <button
                      className="mono text-[#c4cbff] hover:underline"
                      onClick={details}
                    >
                      :{r.port}
                    </button>
                  </td>
                );
                return (
                  <tr key={r.key}>
                    {ports ? [port, proc] : [proc, port]}
                    <td className="mono text-dim">{r.pid}</td>
                    <td>
                      <Kind row={r} />
                    </td>
                    {!preview && (
                      <td>
                        {r.projectId ? (
                          <button
                            className="text-primary max-w-[115px] truncate"
                            onClick={() => go("Projects", r.projectId)}
                          >
                            {name(r)}
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    )}
                    <td className="mono text-dim">
                      <Time since={r.since} />
                    </td>
                    <td>
                      <div className="flex justify-end">
                        {r.kind !== "Service" && !preview && (
                          <Web identity={r.key} url={rowUrl(r, projects)} />
                        )}
                        <Menu items={actions} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {!preview && !id && (
        <p className="text-xs mt-4">
          External servers run outside LocalDeck. System services and
          unrecognized listeners are protected.
        </p>
      )}
    </>
  );
}
export function ProcessDialog({ identity }: { identity: string }) {
  const { projects, listeners } = useDeck((s) => s.data!);
  const row = listeners.find((r) => r.key === identity),
    close = () => set({ selected: undefined });
  return (
    <Modal title="Process details" close={close}>
      {!row ? (
        <p>This process is no longer listening.</p>
      ) : (
        <>
          <Info label="Process">
            {row.name} · PID {row.pid}
          </Info>
          <Info label="Source">
            <Kind row={row} />
          </Info>
          <Info label="TCP listener">
            <code>
              {row.address}:{row.port}
            </code>
          </Info>
          <Info label="Directory">
            <code>{row.cwd || "Unavailable"}</code>
          </Info>
          <Info label="Uptime">
            <Time since={row.since} />
          </Info>
          {row.projectId && (
            <Info label="Project">
              <Button
                variant="ghost"
                onClick={() => go("Projects", row.projectId)}
              >
                {projects.find((p) => p.id === row.projectId)?.name}
                <ChevronRight />
              </Button>
            </Info>
          )}
          {row.kind === "Service" ? (
            <p className="mt-4">
              Protected listener. LocalDeck cannot stop it.
            </p>
          ) : (
            <>
              {row.kind === "External" && (
                <>
                  <p className="my-3">
                    Started outside LocalDeck. Terminal output is unavailable.
                  </p>
                  {!!projects.length && (
                    <select
                      aria-label="Associate project"
                      className="w-full mb-3"
                      value={row.projectId || ""}
                      onChange={(e) =>
                        run(
                          () =>
                            call("associate", {
                              id: e.target.value,
                              key: identity,
                            }),
                          "Associated for this process lifetime",
                        )
                      }
                    >
                      <option disabled value="">
                        Associate with a project…
                      </option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
              <div className="row mt-4">
                <Web identity={identity} url={rowUrl(row, projects)} />
                {!row.projectId && (
                  <Button variant="outline" onClick={() => register(row)}>
                    Register as project
                  </Button>
                )}
                <Button variant="destructive" onClick={() => stop(row)}>
                  <Square />
                  Stop process
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
export function Preferences() {
  const prefs = useDeck((s) => s.data!.prefs);
  const save = (x: Partial<Prefs>) =>
    run(() => call("settings", x), "Settings saved");
  return (
    <>
      <h2 className="mb-3">Application</h2>
      <div className="panel px-5 py-2">
        <Info label="Default browser">
          <div className="flex gap-2 items-center">
            <span className="text-dim text-xs">
              {prefs.browser || "System default"}
            </span>
            {prefs.browser && (
              <Button variant="ghost" onClick={() => save({ browser: "" })}>
                Reset
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() =>
                run(async () => {
                  const browser = await call("browser", null);
                  if (browser) await save({ browser });
                })
              }
            >
              <FolderOpen />
              Choose
            </Button>
          </div>
        </Info>
        <Info label="Process refresh interval">
          <select
            value={prefs.interval}
            onChange={(e) => save({ interval: Number(e.target.value) })}
          >
            {[2, 4, 8, 15, 30, 60].map((v) => (
              <option key={v} value={v}>
                {v} seconds
              </option>
            ))}
          </select>
        </Info>
        <Info label="When closing LocalDeck">
          <select
            value={prefs.quit}
            onChange={(e) => save({ quit: e.target.value as Prefs["quit"] })}
          >
            <option value="stop">Stop managed projects</option>
            <option value="leave">Leave projects running</option>
          </select>
        </Info>
        <Info label="Project view">
          <select
            value={prefs.layout}
            onChange={(e) =>
              save({ layout: e.target.value as Prefs["layout"] })
            }
          >
            <option value="grid">Grid</option>
            <option value="list">List</option>
          </select>
        </Info>
      </div>
      <p className="mt-4 max-w-[620px]">
        Closing the window quits LocalDeck. Servers left running will appear as
        external processes next time. Live logs are available only during the
        managed session.
      </p>
      <p className="mt-6 text-xs">LocalDeck 0.1.0 · Local storage only</p>
    </>
  );
}
