import {
  Clock3,
  Copy,
  ExternalLink,
  Play,
  RotateCw,
  Settings2,
  Square,
  Terminal,
  Trash2,
  XOctagon,
} from "lucide-react";
import type { Item } from "../shared/types";
import {
  address,
  copy,
  Framework,
  Menu,
  Time,
  type Choice,
} from "./components/common";
import { Button } from "./components/ui/button";
import { call, go, run } from "./store";
export function Status({ p }: { p: Item }) {
  const r = p.runtime;
  return (
    <span
      className={
        "inline-flex items-center gap-2 whitespace-nowrap text-xs " +
        (r.status === "Running"
          ? "text-primary"
          : r.error
            ? "text-rose-300"
            : "text-dim")
      }
      title={r.error}
    >
      <i className={"dot " + r.status} />
      {r.status}
      {r.external ? " · External" : ""}
    </span>
  );
}
export function Actions({ p, full = false }: { p: Item; full?: boolean }) {
  const { runtime: r, id } = p;
  const action = (op: "start" | "stop" | "restart" | "kill") =>
    run(() => call("action", { op, id }));
  const active = !!r.pid;
  const menu: Choice[] = [
    ["Project settings", <Settings2 />, () => go("Projects", id, "Settings")],
    ["View logs", <Terminal />, () => go("Projects", id, "Logs")],
    ["Copy URL", <Copy />, () => copy(address(p))],
  ];
  if (active && !r.external) {
    if (!full && r.status !== "Stopping")
      menu.unshift(["Restart", <RotateCw />, () => action("restart")]);
    menu.push(["Force Kill", <XOctagon />, () => action("kill")]);
  }
  if (!active)
    menu.push([
      "Remove project",
      <Trash2 />,
      () => run(() => call("remove", id)),
    ]);
  return (
    <div className="flex items-center gap-1">
      {r.actual && (
        <Button
          size={full ? "sm" : "icon"}
          title="Open in browser"
          variant={full ? "outline" : "ghost"}
          onClick={() => run(() => call("open", { id }))}
        >
          <ExternalLink />
          {full && "Open"}
        </Button>
      )}
      {full && active && !r.external && r.status !== "Stopping" && (
        <Button
          size="sm"
          disabled={r.busy}
          variant="outline"
          onClick={() => action("restart")}
        >
          <RotateCw />
          Restart
        </Button>
      )}
      <Button
        size="sm"
        variant={active ? "outline" : "default"}
        disabled={
          r.busy ||
          r.status === "Stopping" ||
          (r.status === "Starting" && !active)
        }
        onClick={() =>
          r.external
            ? run(() => call("stopExternal", r.listenerKey ?? ""))
            : action(active ? "stop" : "start")
        }
      >
        {active ? <Square /> : <Play />}
        {r.status === "Stopping" ? "Stopping…" : active ? "Stop" : "Start"}
      </Button>
      {r.candidates && (
        <Button
          size="sm"
          variant="outline"
          title="Review unlinked listeners in this directory"
          onClick={() => go("Projects", id, "Processes")}
        >
          Review ({r.candidates})
        </Button>
      )}
      <Menu items={menu} />
    </div>
  );
}
export function ProjectName({ p }: { p: Item }) {
  return (
    <button
      className="flex items-center text-left gap-3 min-w-0 group"
      onClick={() => go("Projects", p.id)}
    >
      <Framework name={p.framework} />
      <div className="min-w-0">
        <div
          className="truncate font-semibold group-hover:text-primary"
          title={p.name}
        >
          {p.name}
        </div>
        <p className="text-xs truncate mt-0.5">{p.framework}</p>
      </div>
    </button>
  );
}
export function Card({ p }: { p: Item }) {
  const r = p.runtime;
  return (
    <article
      className="panel p-[18px] cursor-pointer hover:border-[#474b54] transition-colors"
      onClick={(e) => {
        if (!(e.target as Element).closest("button,[role=menuitem]"))
          go("Projects", p.id);
      }}
    >
      <div className="row">
        <ProjectName p={p} />
        <Status p={p} />
      </div>
      <p className="truncate my-4 text-xs" title={p.directory}>
        {p.directory}
      </p>
      <div className="row">
        <code className="truncate" title={address(p)}>
          {address(p)}
        </code>
        <Button
          variant="ghost"
          size="icon"
          title="Copy URL"
          onClick={() => copy(address(p))}
        >
          <Copy />
        </Button>
      </div>
      <div className="row mono text-dim mt-1">
        <span>
          Port {p.port}
          {r.actual && r.actual !== p.port ? " → " + r.actual : ""}
        </span>
        <span>{r.pid ? "PID " + r.pid : "—"}</span>
      </div>
      {r.error && (
        <p className="mt-3 text-xs text-rose-300 break-words">{r.error}</p>
      )}
      <div className="row mt-4 pt-3 border-t border-line">
        <span className="inline-flex items-center gap-1.5 text-xs text-dim">
          <Clock3 size={13} />
          <Time since={r.since} />
        </span>
        <Actions p={p} />
      </div>
    </article>
  );
}
