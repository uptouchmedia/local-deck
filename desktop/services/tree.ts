import type { Proc } from "./macos";
import type { Listener } from "../../shared/types";

function append<T>(map: Map<number, T[]>, key: number, item: T) {
  const bucket = map.get(key);
  if (bucket) bucket.push(item);
  else map.set(key, [item]);
}

// Build the indexes once per OS snapshot. Never seed a tree from a reused PID.
export class ProcessTree {
  private children = new Map<number, Proc[]>();
  private groups = new Map<number, Proc[]>();
  private ports = new Map<number, Listener[]>();
  constructor(
    private table: Map<number, Proc>,
    rows: Listener[],
  ) {
    for (const p of table.values()) {
      append(this.children, p.parent, p);
      append(this.groups, p.group, p);
    }
    for (const row of rows) append(this.ports, row.pid, row);
  }
  collect(root: Proc, previous: Proc[]) {
    const live = new Map<number, Proc>();
    const visit = (p: Proc) => {
      if (p.uid === root.uid) live.set(p.pid, p);
    };
    for (const member of previous) {
      const p = this.table.get(member.pid);
      if (p?.identity === member.identity) visit(p);
    }
    if ([...live.values()].some((p) => p.group === root.pid)) {
      for (const p of this.groups.get(root.pid) ?? []) visit(p);
    }
    // Map iteration also visits descendants appended during this traversal.
    for (const p of live.values())
      for (const child of this.children.get(p.pid) ?? []) visit(child);
    const members = [...live.values()];
    return {
      members,
      sockets: members.flatMap((p) => this.ports.get(p.pid) ?? []),
    };
  }
}
