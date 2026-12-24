import { ChevronLeft } from "lucide-react";
import { lazy, Suspense } from "react";
import { commandSummary } from "../shared/privacy";
import type { Item } from "../shared/types";
import { address, Framework, Info, Time, Web } from "./components/common";
import { Button } from "./components/ui/button";
import { Actions, Status } from "./project-card";
import { ProjectForm } from "./project-form";
import { go, set, useDeck, type Tab } from "./store";
import { Listeners } from "./system";
const Logs = lazy(() => import("./logs"));
export function Details({ project: p }: { project: Item }) {
  const tab = useDeck((s) => s.tab),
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
            <code>{commandSummary(p.command)}</code>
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
          {r.candidates && (
            <p className="mb-3">
              Other listeners share this folder. Select the correct process to
              associate it, or start a separate server on the configured port.
            </p>
          )}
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
