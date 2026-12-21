import { useState, useEffect, lazy, Suspense, type FormEvent } from "react";
import {
  Activity,
  Box,
  CircleAlert,
  CircleStop,
  Copy,
  ExternalLink,
  FolderOpen,
  LayoutGrid,
  List,
  Play,
  Plus,
  RotateCw,
  Settings2,
  Square,
  Terminal,
  Trash2,
  XOctagon,
  ChevronLeft,
  ArrowRight,
  Clock3,
  FolderKanban,
  SearchX,
} from "lucide-react";
import type { Item, Manager, ProjectConfig, PortResult } from "../shared/types";
import { localUrl } from "../shared/url";
import { Button } from "./components/ui/button";
import {
  Time,
  Framework,
  Modal,
  Menu,
  Web,
  Info,
  copy,
  address,
  type Choice,
} from "./components/common";
import {
  call,
  run,
  go,
  useDeck,
  set,
  errorText,
  notify,
  type Tab,
} from "./store";
import { Listeners } from "./system";
const Logs = lazy(() => import("./logs"));
const frameworks = [
  "Next.js",
  "React + Vite",
  "Vite",
  "Vue",
  "Nuxt",
  "Angular",
  "NestJS",
  "Express",
  "Node.js",
];
const blank: ProjectConfig = {
  name: "",
  directory: "",
  framework: "Node.js",
  manager: "npm",
  command: "",
  port: 3000,
  url: "http://localhost:3000",
  autoOpen: false,
};
function Status({ p }: { p: Item }) {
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
function Actions({ p, full = false }: { p: Item; full?: boolean }) {
  const { runtime: r, id } = p;
  const row = useDeck((s) =>
    s.data!.listeners.find((x) => x.pid === r.pid && x.port === r.actual),
  );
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
          r.external && row
            ? run(() => call("stopExternal", row.key))
            : action(active ? "stop" : "start")
        }
      >
        {active ? <Square /> : <Play />}
        {r.status === "Stopping" ? "Stopping…" : active ? "Stop" : "Start"}
      </Button>
      <Menu items={menu} />
    </div>
  );
}
function ProjectName({ p }: { p: Item }) {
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
function Card({ p }: { p: Item }) {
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
export function Dashboard() {
  const { data, page, search, filter } = useDeck();
  const { projects, prefs } = data!;
  const filtered = projects.filter(
    (p) =>
      [
        p.name,
        p.directory,
        p.framework,
        p.port,
        p.runtime.actual,
        p.runtime.pid,
        p.url,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "All" || p.runtime.status === filter),
  );
  const stats = [
    ["Total projects", Box, projects.length, "#a6b4ff"],
    [
      "Running",
      Activity,
      projects.filter((p) => p.runtime.status === "Running").length,
      "#6ee7bc",
    ],
    [
      "Stopped",
      CircleStop,
      projects.filter((p) => p.runtime.status === "Stopped").length,
      "#abb1be",
    ],
    [
      "Errors",
      CircleAlert,
      projects.filter((p) =>
        ["Error", "Port Conflict"].includes(p.runtime.status),
      ).length,
      "#fc8795",
    ],
  ] as const;
  return (
    <>
      {page === "Overview" && (
        <div className="panel grid grid-cols-4 py-5 mb-8">
          {stats.map(([label, Icon, num, color]) => (
            <div
              key={label}
              className="border-r border-line last:border-0 px-[8%]"
            >
              <div className="text-[13px] flex items-center gap-2 text-dim">
                <Icon color={color} size={16} />
                {label}
              </div>
              <div className="mt-2 text-[26px] leading-none font-semibold tracking-tight">
                {num}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="row mb-4">
        <h2>
          {page === "Overview" ? "Projects" : "All projects"}{" "}
          <span className="text-xs text-dim ml-1.5 font-normal">
            {filtered.length}
          </span>
        </h2>
        <div className="flex items-center gap-3">
          <select
            aria-label="Filter projects"
            value={filter}
            onChange={(e) => set({ filter: e.target.value })}
          >
            <option value="All">All statuses</option>
            {[
              "Running",
              "Starting",
              "Stopping",
              "Stopped",
              "Error",
              "Port Conflict",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <div className="flex p-0.5 rounded-md border border-line">
            {(["grid", "list"] as const).map((layout) => (
              <Button
                key={layout}
                size="icon"
                variant="ghost"
                className={
                  "size-7 " +
                  (prefs.layout === layout ? "bg-muted text-white" : "")
                }
                title={layout + " view"}
                onClick={() => run(() => call("settings", { layout }))}
              >
                {layout === "grid" ? <LayoutGrid /> : <List />}
              </Button>
            ))}
          </div>
        </div>
      </div>
      {!filtered.length ? (
        <div className="panel flex flex-col items-center text-center py-8 px-4 bg-[#15171b] border-dashed border-[#363942]">
          {projects.length ? (
            <>
              <SearchX className="text-dim mb-3" />
              <h2>No matching projects</h2>
              <Button
                variant="ghost"
                className="mt-3"
                onClick={() => set({ filter: "All", search: "" })}
              >
                Clear filters
              </Button>
            </>
          ) : (
            <>
              <div className="mb-4 size-12 rounded-xl flex items-center justify-center text-primary border border-[#34554b] bg-[#1e302d]">
                <FolderKanban size={25} />
              </div>
              <h2>Add your first project</h2>
              <p className="mt-1 mb-4">
                Choose a local folder to detect its framework, scripts and port.
              </p>
              <Button variant="outline" onClick={() => set({ form: "" })}>
                <FolderOpen />
                Choose folder
              </Button>
            </>
          )}
        </div>
      ) : prefs.layout === "grid" ? (
        <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(304px,1fr))]">
          {filtered.map((p) => (
            <Card key={p.id} p={p} />
          ))}
        </div>
      ) : (
        <div className="panel overflow-x-auto">
          <table>
            <thead>
              <tr>
                {[
                  "Project",
                  "Status",
                  "Local URL / Port",
                  "PID",
                  "Uptime",
                  "Actions",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="max-w-[230px]">
                    <ProjectName p={p} />
                    <p className="truncate text-xs mt-1" title={p.directory}>
                      {p.directory}
                    </p>
                  </td>
                  <td>
                    <Status p={p} />
                  </td>
                  <td>
                    <code>{address(p)}</code>
                    <p>Configured {p.port}</p>
                  </td>
                  <td>{p.runtime.pid || "—"}</td>
                  <td>
                    <Time since={p.runtime.since} />
                  </td>
                  <td>
                    <Actions p={p} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page === "Overview" && (
        <>
          <div className="row mt-8 mb-3">
            <h2>Running processes</h2>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => go("Running Processes")}
            >
              View all <ArrowRight />
            </Button>
          </div>
          <Listeners preview />
        </>
      )}
    </>
  );
}
export function ProjectForm({
  initial,
  onClose,
  project,
}: {
  initial: string;
  onClose: () => void;
  project?: Item;
}) {
  const [cfg, replace] = useState<ProjectConfig>(() => {
    if (!project) return blank;
    const { id, runtime, ...config } = project;
    return config;
  });
  const [scripts, list] = useState<string[]>([]),
    [error, fail] = useState(""),
    [working, busy] = useState(false),
    [port, check] = useState<PortResult>();
  function patch(fields: Partial<ProjectConfig>) {
    replace((p) => ({ ...p, ...fields }));
  }
  async function browse(path?: string) {
    busy(true);
    fail("");
    try {
      const row = path
        ? useDeck.getState().data?.listeners.find((l) => l.key === path)
        : undefined;
      path = row?.cwd || path || (await call("folder", null)) || "";
      if (!path) return;
      const d = await call("detect", path);
      list(d.scripts);
      replace(
        row
          ? {
              ...d.config,
              port: row.port,
              url: localUrl(d.config.url, row.port),
            }
          : d.config,
      );
      fail(d.warning || "");
    } catch (e) {
      fail(errorText(e));
    } finally {
      busy(false);
    }
  }
  useEffect(() => {
    if (!project) void browse(initial);
    else
      void call("detect", project.directory)
        .then((d) => list(d.scripts))
        .catch(() => {});
  }, []);
  useEffect(() => {
    let current = true;
    check(undefined);
    if (cfg.port < 1 || cfg.port > 65535) return;
    const t = setTimeout(() => {
      call("port", { port: cfg.port, id: project?.id })
        .then((x) => {
          if (current) check(x);
        })
        .catch((e) => fail(errorText(e)));
    }, 350);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [cfg.port]);
  function changePort(value: number) {
    let url = cfg.url;
    try {
      if (value > 0 && value <= 65535)
        url = localUrl(url, value).replace(/\/$/, "");
    } catch {}
    patch({ port: value, url });
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    busy(true);
    fail("");
    const restart =
      (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
      "restart";
    try {
      const id = await call("save", { id: project?.id, config: cfg, restart });
      if (id) {
        notify(restart ? "Restarting project…" : "Project saved");
        onClose();
        if (!project) set({ filter: "All", search: "" });
      }
    } catch (e) {
      fail(errorText(e));
    } finally {
      busy(false);
    }
  }
  const form = (
    <form onSubmit={save} className="grid grid-cols-2 gap-4">
      <label className="formlabel col-span-2">
        Project directory
        <div className="flex gap-2">
          <input
            required
            className="field mono"
            placeholder="/path/to/project"
            value={cfg.directory}
            onChange={(e) => patch({ directory: e.target.value })}
          />
          <Button
            type="button"
            disabled={working}
            variant="outline"
            onClick={() => browse()}
          >
            <FolderOpen />
            Browse
          </Button>
        </div>
      </label>
      <label className="formlabel">
        Project name
        <input
          required
          className="field"
          value={cfg.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
      </label>
      <label className="formlabel">
        Framework
        <input
          list="frameworks"
          className="field"
          required
          value={cfg.framework}
          onChange={(e) => patch({ framework: e.target.value })}
        />
        <datalist id="frameworks">
          {frameworks.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </datalist>
      </label>
      <label className="formlabel">
        Package manager
        <select
          value={cfg.manager}
          onChange={(e) => {
            const manager = e.target.value as Manager;
            patch({
              manager,
              command: cfg.command.replace(/^(npm|pnpm|yarn|bun)\b/, manager),
            });
          }}
        >
          {["npm", "pnpm", "yarn", "bun"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label className="formlabel">
        Package script
        <select
          value=""
          disabled={!scripts.length}
          onChange={(e) =>
            patch({ command: cfg.manager + " run " + e.target.value })
          }
        >
          <option value="" disabled>
            {scripts.length ? "Select a script" : "No scripts detected"}
          </option>
          {scripts.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="formlabel col-span-2">
        Startup command
        <input
          required
          className="field mono"
          placeholder="npm run dev"
          value={cfg.command}
          onChange={(e) => patch({ command: e.target.value })}
        />
        <p className="text-xs">
          Use <code>{"{port}"}</code> for a custom port flag.{" "}
          {frameworks.slice(0, 6).includes(cfg.framework)
            ? "Standard dev commands receive --port automatically."
            : "Only PORT is set automatically. Your server must read it or use a custom flag."}
        </p>
      </label>
      <label className="formlabel">
        Configured port
        <input
          type="number"
          className="field mono"
          required
          min="1"
          max="65535"
          value={cfg.port || ""}
          onChange={(e) => changePort(Number(e.target.value))}
        />
      </label>
      <label className="formlabel">
        Local URL
        <input
          className="field mono"
          type="url"
          required
          value={cfg.url}
          onChange={(e) => patch({ url: e.target.value })}
        />
      </label>
      {port && !port.available && (
        <div className="warn col-span-2 row">
          Port {cfg.port} · {port.owner}
          {port.alternative && (
            <Button
              size="sm"
              type="button"
              variant="outline"
              onClick={() => changePort(port.alternative!)}
            >
              Use {port.alternative}
            </Button>
          )}
        </div>
      )}
      <label className="flex items-center gap-2 text-[13px] col-span-2">
        <input
          type="checkbox"
          checked={cfg.autoOpen}
          onChange={(e) => patch({ autoOpen: e.target.checked })}
        />
        Open browser when ready
      </label>
      {error && <div className="warn col-span-2">{error}</div>}
      <div className="row col-span-2 pt-4 border-t border-line">
        {project ? (
          <Button
            type="button"
            variant="destructive"
            disabled={!!project.runtime.pid && !project.runtime.external}
            onClick={() =>
              run(async () => {
                if (await call("remove", project.id)) go("Projects");
              })
            }
          >
            <Trash2 />
            Remove
          </Button>
        ) : (
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={working}>
            {working ? "Working…" : project ? "Save changes" : "Save project"}
          </Button>
          {project?.runtime.pid && !project.runtime.external && (
            <Button
              type="submit"
              variant="outline"
              value="restart"
              disabled={working}
            >
              Save & restart
            </Button>
          )}
        </div>
      </div>
    </form>
  );
  return project ? (
    <div className="panel p-6 max-w-[750px]">{form}</div>
  ) : (
    <Modal title="Add project" close={onClose}>
      {form}
    </Modal>
  );
}
export function Details({ project: p }: { project: Item }) {
  const { tab } = useDeck(),
    r = p.runtime;
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="mb-4 -ml-2"
        onClick={() => go("Projects")}
      >
        <ChevronLeft />
        Projects
      </Button>
      <div className="row">
        <div className="flex items-center gap-3 min-w-0">
          <Framework name={p.framework} />
          <h1 className="truncate">{p.name}</h1>
          <Status p={p} />
        </div>
        <Actions full p={p} />
      </div>
      <div className="flex gap-6 border-b border-line my-6">
        {(["Overview", "Logs", "Processes", "Settings"] as Tab[]).map((t) => (
          <button
            className={
              "pb-3 border-b-2 text-[13px] " +
              (t === tab
                ? "border-primary text-white"
                : "border-transparent text-dim")
            }
            key={t}
            onClick={() => set({ tab: t })}
          >
            {t}
          </button>
        ))}
      </div>
      {r.error && <div className="warn mb-4">{r.error}</div>}
      {tab === "Overview" ? (
        <div className="panel px-5 py-1">
          <Info label="Local URL">
            <div className="flex items-center gap-3">
              <code>{address(p)}</code>
              {r.actual && <Web url={address(p)} id={p.id} />}
            </div>
          </Info>
          <Info label="Directory">
            <code>{p.directory}</code>
          </Info>
          <Info label="Framework">{p.framework}</Info>
          <Info label="Startup command">
            <code>{p.command}</code>
          </Info>
          <Info label="Configured port">{p.port}</Info>
          <Info label="Listening port">{r.actual || "—"}</Info>
          <Info label="Process ID">{r.pid || "—"}</Info>
          <Info label="Uptime">
            <Time since={r.since} />
          </Info>
        </div>
      ) : tab === "Logs" ? (
        <Suspense fallback={<p>Loading terminal…</p>}>
          <Logs project={p} />
        </Suspense>
      ) : tab === "Processes" ? (
        <>
          <Listeners id={p.id} />
          {r.members && (
            <div className="panel mt-4 px-4">
              {r.members.map((x) => (
                <Info label={x.name} key={x.pid}>
                  PID {x.pid}
                </Info>
              ))}
            </div>
          )}
        </>
      ) : (
        <ProjectForm
          initial=""
          project={p}
          onClose={() => set({ tab: "Overview" })}
        />
      )}
    </>
  );
}
