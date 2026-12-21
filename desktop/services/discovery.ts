import { directories, processTable, sockets, signal, type Proc } from "./macos";
import type { Listener, Project } from "../../shared/types";
export type Scan = { table: Map<number, Proc>; listeners: Listener[] };
export async function scan(): Promise<Scan> {
  const [table, ports] = await Promise.all([processTable(), sockets()]);
  if (!table.has(process.pid))
    throw Error("macOS process metadata unavailable.");
  const dirs = await directories([...new Set(ports.map((s) => s.pid))]);
  const listeners: Listener[] = [];
  for (const { pid, port, address } of ports) {
    const p = table.get(pid);
    if (!p) continue;
    const cwd = dirs.get(pid);
    const dev =
      p.uid === process.getuid!() &&
      pid !== process.pid &&
      !!cwd &&
      cwd !== "/" &&
      !/^\/(System|Applications|Library|usr|sbin|bin)(\/|$)/.test(cwd) &&
      !p.executable.includes(".app/") &&
      /^(node(js)?|bun|deno|next-server.*|python[\d.]*|ruby|php|vite|npm|tsx)$/i.test(
        p.name,
      );
    listeners.push({
      key: p.identity + ":" + port,
      pid,
      port,
      name: p.name,
      cwd,
      since: p.since,
      kind: dev ? "External" : "Service",
      address,
    });
  }
  return { table, listeners: listeners.sort((a, b) => a.port - b.port) };
}
export class Discovery {
  links = new Map<string, string>();
  match(rows: Listener[], projects: Project[], owners: Map<number, string>) {
    for (const row of rows) {
      const owner = owners.get(row.pid);
      if (owner) {
        row.kind = "Managed";
        row.projectId = owner;
      } else if (row.kind === "External")
        row.projectId =
          projects.find((p) => this.links.get(row.key) === p.id)?.id ||
          projects.find((p) => p.directory === row.cwd)?.id;
    }
    for (const key of this.links.keys())
      if (!rows.some((r) => r.key === key)) this.links.delete(key);
  }
  async stop(row: Listener) {
    const { table, listeners } = await scan();
    const fresh = listeners.find((p) => p.key === row.key);
    if (
      !fresh ||
      fresh.kind !== "External" ||
      row.kind !== "External" ||
      row.cwd !== fresh.cwd ||
      row.name !== fresh.name
    )
      throw Error("Process changed or protected. Refresh and try again.");
    await signal([table.get(row.pid)!], "SIGTERM");
  }
}
