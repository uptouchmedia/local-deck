import {
  Activity,
  ArrowRight,
  Box,
  CircleAlert,
  CircleStop,
  FolderKanban,
  FolderOpen,
  LayoutGrid,
  List,
  SearchX,
} from "lucide-react";
import { address, Time } from "./components/common";
import { Button } from "./components/ui/button";
import { Actions, Card, ProjectName, Status } from "./project-card";
import { call, go, run, set, useDeck } from "./store";
import { Listeners } from "./system";
export function Dashboard() {
  const data = useDeck((s) => s.data),
    page = useDeck((s) => s.page),
    search = useDeck((s) => s.search),
    filter = useDeck((s) => s.filter);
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
