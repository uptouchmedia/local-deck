import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Pause,
  Play,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mergeLogs } from "../shared/logs";
import type { Item, LogEntry } from "../shared/types";
import { copy } from "./components/common";
import { Button } from "./components/ui/button";
import { call, notify, run } from "./store";
function stamp(e: LogEntry) {
  return new Date(e.at).toTimeString().slice(0, 8);
}
export default function Logs({ project }: { project: Item }) {
  const id = project.id;
  const host = useRef<HTMLDivElement>(null),
    term = useRef<Terminal | null>(null),
    search = useRef<SearchAddon | null>(null);
  const [query, setQuery] = useState(""),
    [paused, setPaused] = useState(false);
  const pause = useRef(false);
  useEffect(() => {
    const t = (term.current = new Terminal({
      theme: {
        background: "#0c0d10",
        foreground: "#e1e4eb",
        red: "#ff818b",
        black: "#6b7280",
        brightBlack: "#8b96a6",
      },
      scrollback: 5000,
      convertEol: true,
      disableStdin: true,
      fontFamily: "Menlo, monospace",
      fontSize: 12,
      lineHeight: 1.4,
    }));
    const fit = new FitAddon(),
      finder = (search.current = new SearchAddon());
    t.loadAddon(fit);
    t.loadAddon(finder);
    t.open(host.current!);
    fit.fit();
    const observer = new ResizeObserver(() => fit.fit());
    observer.observe(host.current!);
    let last = 0,
      alive = true,
      queue: LogEntry[] | undefined = [];
    function write(entries: LogEntry[]) {
      const lines = entries.filter((e) => e.seq > last);
      if (!lines.length) return;
      last = lines[lines.length - 1].seq;
      const top = t.buffer.active.viewportY;
      t.write(
        lines
          .map(
            (e) =>
              "\x1b[90m" +
              stamp(e) +
              "  \x1b[0m" +
              (e.stream === "err"
                ? "\x1b[31m"
                : e.stream === "system"
                  ? "\x1b[36m"
                  : "") +
              e.text +
              "\x1b[0m",
          )
          .join(""),
        () => {
          if (alive) {
            if (pause.current) t.scrollToLine(top);
            else t.scrollToBottom();
          }
        },
      );
    }
    const off = window.deck.onLogs((key, entries) => {
      if (id !== key) return;
      if (!entries.length) {
        queue = undefined;
        t.reset();
        return;
      }
      if (queue) queue.push(...entries);
      else write(entries);
    });
    void run(async () => {
      const entries = await call("watch", id);
      if (alive && queue) {
        write(mergeLogs(entries, queue));
        queue = undefined;
      }
    });
    return () => {
      alive = false;
      off();
      void run(() => call("watch", null));
      observer.disconnect();
      t.dispose();
    };
  }, [id]);
  const find = (back = false) => {
    if (query && !search.current?.[back ? "findPrevious" : "findNext"](query))
      notify("No matches");
  };
  return (
    <>
      {project.runtime.external && (
        <p className="mb-4">
          External process output is unavailable. Any entries below are from
          earlier managed runs.
        </p>
      )}
      <div className="row mb-3">
        <div className="flex items-center">
          <input
            className="field max-w-56"
            placeholder="Search logs…"
            type="search"
            value={query}
            onKeyDown={(e) => {
              if (e.key === "Enter") find(e.shiftKey);
            }}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            title="Previous match"
            disabled={!query}
            size="icon"
            variant="ghost"
            onClick={() => find(true)}
          >
            <ChevronUp />
          </Button>
          <Button
            title="Next match"
            disabled={!query}
            size="icon"
            variant="ghost"
            onClick={() => find()}
          >
            <ChevronDown />
          </Button>
        </div>
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              pause.current = !paused;
              setPaused(!paused);
              if (paused) term.current?.scrollToBottom();
            }}
          >
            {paused ? <Play /> : <Pause />}
            {paused ? "Resume scroll" : "Pause scroll"}
          </Button>
          <Button
            title="Copy logs"
            variant="ghost"
            size="icon"
            onClick={() =>
              run(async () =>
                copy(
                  (await call("logs", id))
                    .map((e) => stamp(e) + "  " + e.text)
                    .join("")
                    .replace(/\x1b\[[0-9;]*m/g, ""),
                ),
              )
            }
          >
            <Copy />
          </Button>
          <Button
            title="Clear logs"
            variant="ghost"
            size="icon"
            onClick={() => run(() => call("clear", id))}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <div
        ref={host}
        className="panel bg-[#0c0d10] p-4 h-[calc(100vh-340px)] min-h-[260px]"
      />
    </>
  );
}
