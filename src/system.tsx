import {
  Copy,
  ExternalLink,
  Info as InfoIcon,
  Plus,
  Server,
  Square,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import type { Listener } from "../shared/types";
import {
  Menu,
  Time,
  Web,
  copy,
  rowUrl,
  type Choice,
} from "./components/common";
import { Kind, register, stop } from "./listener-actions";
import { call, go, run, set, useDeck } from "./store";
export function Listeners({
  preview = false,
  id,
}: {
  preview?: boolean;
  id?: string;
}) {
  const page = useDeck((s) => s.page),
    data = useDeck((s) => s.data),
    search = useDeck((s) => s.search);
  const [type, filter] = useState("All");
  const { listeners, projects, scannedAt } = data!;
  const directory = id
    ? projects.find((p) => p.id === id)?.directory
    : undefined;
  const ports = page === "Ports";
  const index = new Map(projects.map((p) => [p.id, p]));
  const name = (r: Listener) => index.get(r.projectId ?? "")?.name;
  const rank = { Managed: 0, External: 1, Service: 2 };
  const rows = listeners
    .filter(
      (r) =>
        (!id ||
          r.projectId === id ||
          (r.kind === "External" &&
            !r.projectId &&
            directory &&
            r.cwd === directory)) &&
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
                    [
                      "Copy URL",
                      <Copy />,
                      () => copy(rowUrl(r, index.get(r.projectId ?? ""))),
                    ],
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
                          <Web
                            identity={r.key}
                            url={rowUrl(r, index.get(r.projectId ?? ""))}
                          />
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
