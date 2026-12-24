import type { Listener } from "../shared/types";
import { call, go, run, set } from "./store";
export function Kind({ row }: { row: Listener }) {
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
export function stop(row: Listener) {
  return run(() =>
    row.kind === "Managed" && row.projectId
      ? call("action", { op: "stop", id: row.projectId })
      : call("stopExternal", row.key),
  );
}
export function register(row: Listener) {
  go("Projects");
  set({ form: row.key });
}
