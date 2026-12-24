import {
  Activity,
  AlertCircle,
  ChevronRight,
  FolderKanban,
  LayoutDashboard,
  LoaderCircle,
  Network,
  Plus,
  RefreshCw,
  Search,
  Settings2,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "./components/ui/button";
import { Details } from "./details";
import "./index.css";
import { Preferences } from "./preferences";
import { ProcessDialog } from "./process-dialog";
import { ProjectForm } from "./project-form";
import { Dashboard } from "./projects";
import { call, go, run, set, update, useDeck, type Page } from "./store";
import { Listeners } from "./system";
const nav = [
  ["Overview", LayoutDashboard],
  ["Projects", FolderKanban],
  ["Running Processes", Activity],
  ["Ports", Network],
  ["Settings", Settings2],
] as const;
function App() {
  const data = useDeck((s) => s.data);
  const page = useDeck((s) => s.page);
  const search = useDeck((s) => s.search);
  const detail = useDeck((s) => s.detail);
  const form = useDeck((s) => s.form);
  const selected = useDeck((s) => s.selected);
  const failure = useDeck((s) => s.failure);
  const project = data?.projects.find((p) => p.id === detail);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const off = window.deck.onChange((patch) => {
      const data = useDeck.getState().data;
      if (data) set({ data: { ...data, ...patch } });
    });
    void update();
    return off;
  }, []);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (document.querySelector("[role=dialog]")) return;
      if (e.metaKey || e.ctrlKey) {
        const i = Number(e.key) - 1;
        if (nav[i]) go(nav[i][0] as Page);
        else if (e.key === "n") set({ form: "" });
        else if (e.key === ",") go("Settings");
        else if (["f", "k"].includes(e.key)) input.current?.focus();
        else if (e.key === "r")
          void run(() => call("refresh", null), "Processes refreshed");
        else return;
        e.preventDefault();
      } else if (e.key === "Escape" && detail) go("Projects");
    };
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("keydown", keys);
    };
  }, [detail]);
  const recent = data?.projects.find((p) => p.id === data.prefs.recent);
  const home = page === "Overview" || page === "Projects";
  return (
    <div className="flex h-screen">
      <aside>
        <div className="brand drag">
          <svg
            width="27"
            height="29"
            viewBox="0 0 30 30"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d="M2 9 15 2 28 9 15 16Z" fill="currentColor" stroke="none" />
            <path d="m3 15 12 6.5L27 15M3 21l12 6.5L27 21" />
          </svg>
          LocalDeck
        </div>
        <div className="caption pl-3 mb-2">Workspace</div>
        {nav.map(([label, Icon], i) => (
          <button
            key={label}
            title={label + "  ⌘" + (i + 1)}
            className={"nav " + (page === label ? "active" : "")}
            onClick={() => go(label)}
          >
            <Icon />
            {label}
            {label === "Projects" && data && (
              <small>{data.projects.length}</small>
            )}
          </button>
        ))}
        {recent && (
          <>
            <div className="caption pl-3 mt-8 mb-2">Last opened</div>
            <button className="nav" onClick={() => go("Projects", recent.id)}>
              <span className={"dot " + recent.runtime.status} />
              <span className="truncate">{recent.name}</span>
            </button>
          </>
        )}
        <div className="mt-auto p-3 flex gap-2.5 items-center text-xs text-dim">
          <span
            className={
              "dot " +
              (data?.scannedAt && !data.problem ? "Running" : "Starting")
            }
          />
          {data?.problem
            ? "Monitor unavailable"
            : data?.scannedAt
              ? "Monitoring local ports"
              : "Scanning…"}
        </div>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="drag">
          <span className="flex gap-2 items-center text-dim">
            <span>LocalDeck</span>
            <ChevronRight size={14} />
            <span className="text-white">{page}</span>
          </span>
          {!project && page !== "Settings" && (
            <label className="search">
              <Search size={16} />
              <input
                ref={input}
                type="search"
                placeholder={
                  home ? "Search projects…" : "Search by port, PID or name…"
                }
                value={search}
                onChange={(e) => set({ search: e.target.value })}
              />
              <kbd>⌘ K</kbd>
            </label>
          )}
        </header>
        <div className="overflow-auto flex-1" key={detail || page}>
          <div className="content">
            {failure || data?.problem ? (
              <div className="warn mb-5">
                {failure || data?.problem}{" "}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    run(async () => {
                      await call("refresh", null);
                      await update();
                    })
                  }
                >
                  Retry
                </Button>
              </div>
            ) : null}
            {!data ? (
              <LoaderCircle className="animate-spin" />
            ) : project ? (
              <Details project={project} />
            ) : (
              <>
                <div className="flex items-center justify-between mb-6">
                  <h1>{page}</h1>
                  <div className="flex gap-2">
                    {page !== "Settings" && (
                      <Button
                        title="Refresh processes (⌘R)"
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          run(
                            () => call("refresh", null),
                            "Processes refreshed",
                          )
                        }
                      >
                        <RefreshCw />
                      </Button>
                    )}
                    {home && (
                      <Button
                        onClick={() => set({ form: "" })}
                        title="Add project (⌘N)"
                      >
                        <Plus />
                        Add Project
                      </Button>
                    )}
                  </div>
                </div>
                {home ? (
                  <Dashboard />
                ) : page === "Settings" ? (
                  <Preferences />
                ) : (
                  <Listeners />
                )}
              </>
            )}
          </div>
        </div>
      </main>
      {data && form !== undefined && (
        <ProjectForm initial={form} onClose={() => set({ form: undefined })} />
      )}
      {data && selected && <ProcessDialog identity={selected} />}
      <Toast />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

function Toast() {
  const toast = useDeck((s) => s.toast);
  return (
    <>
      {" "}
      {toast && (
        <div
          className="toast"
          role="status"
          onClick={() => set({ toast: undefined })}
        >
          <AlertCircle size={16} />
          {toast}
        </div>
      )}
    </>
  );
}
