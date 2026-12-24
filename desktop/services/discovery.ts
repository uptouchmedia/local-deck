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
  private links = new Map<string, string>();
  external = new Map<string, Listener>();
  candidates = new Map<string, Listener[]>();
  associate(key: string, id: string) {
    for (const [previous, project] of this.links)
      if (project === id) this.links.delete(previous);
    this.links.set(key, id);
  }
  match(rows: Listener[], projects: Project[], owners: Map<number, string>) {
    const byDir = new Map(projects.map((p) => [p.directory, p]));
    const ids = new Set(projects.map((p) => p.id));
    const active = new Set<string>();
    this.external.clear();
    this.candidates.clear();
    for (const row of rows) {
      delete row.projectId;
      const owner = owners.get(row.pid);
      if (owner) {
        row.kind = "Managed";
        row.projectId = owner;
        continue;
      }
      if (row.kind !== "External") continue;
      active.add(row.key);
      const explicit = this.links.get(row.key);
      if (explicit && ids.has(explicit)) {
        this.external.set(explicit, row);
        row.projectId = explicit;
        continue;
      }
      const p = row.cwd && byDir.get(row.cwd);
      if (!p) continue;
      let list = this.candidates.get(p.id);
      if (!list) {
        list = [];
        this.candidates.set(p.id, list);
      }
      list.push(row);
    }
    for (const [key, id] of this.links)
      if (!active.has(key) || !ids.has(id)) this.links.delete(key);
    for (const p of projects) {
      if (this.external.has(p.id)) continue;
      const exact = this.candidates
        .get(p.id)
        ?.filter((row) => row.port === p.port);
      if (exact?.length === 1) {
        exact[0].projectId = p.id;
        this.external.set(p.id, exact[0]);
      }
    }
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
    const target = table.get(row.pid);
    if (!target || !(await signal([target], "SIGTERM")).length)
      throw Error(
        "Listener changed before it could be stopped. Refresh and try again.",
      );
  }
}
