import { spawn, type ChildProcess } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import type { Project, Runtime, Listener, Snapshot } from "../../shared/types";
import { directory } from "./detection";
import { Discovery, scan } from "./discovery";
import { environment, signal, processTable, type Proc } from "./macos";
import { checkPort, startup } from "./ports";
import type { Projects } from "./projects";
import type { Settings } from "./settings";
import type { Logs } from "./logs";

type Job = {
  child: ChildProcess;
  root: Proc;
  members: Proc[];
  start: number;
  opened: boolean;
  exit?: string;
  stopping: boolean;
};
export class Processes {
  private jobs = new Map<string, Job>();
  private states = new Map<string, Runtime>();
  private busy = new Set<string>();
  isBusy(id: string) {
    return this.busy.has(id);
  }
  private pending?: Promise<void>;
  private timer?: NodeJS.Timeout;
  private closed = false;
  private env = environment();
  discovery = new Discovery();
  listeners: Listener[] = [];
  problem?: string;
  scannedAt = 0;
  constructor(
    private projects: Projects,
    private settings: Settings,
    private logs: Logs,
    private runner: string,
    private change: () => void,
    private open: (id: string) => Promise<void>,
  ) {}
  has(id: string) {
    return this.jobs.has(id);
  }
  state(id: string): Runtime {
    const row = this.listeners.find(
      (p) => p.kind === "External" && p.projectId === id,
    );
    if (row && !this.has(id))
      return {
        status: "Running",
        pid: row.pid,
        actual: row.port,
        since: row.since,
        external: true,
      };
    const state = this.states.get(id);
    if (
      state?.status === "Port Conflict" &&
      !this.listeners.some((l) => l.port === this.projects.get(id).port)
    )
      return { status: "Stopped" };
    return { ...(state || { status: "Stopped" }), busy: this.busy.has(id) };
  }
  snapshot(): Snapshot {
    return {
      projects: this.projects.all.map((p) => ({
        ...p,
        runtime: this.state(p.id),
      })),
      prefs: this.settings.value,
      listeners: this.listeners,
      scannedAt: this.scannedAt,
      problem: this.problem,
    };
  }
  private set(id: string, state: Runtime) {
    this.states.set(id, state);
    this.change();
  }
  resetState(id: string) {
    this.states.delete(id);
  }
  forget(id: string) {
    this.resetState(id);
    this.logs.clear(id);
  }
  monitor() {
    clearTimeout(this.timer);
    if (this.closed) return;
    const delay = [...this.jobs.keys()].some(
      (id) => this.states.get(id)?.status === "Starting",
    )
      ? 750
      : this.settings.value.interval * 1000;
    this.timer = setTimeout(() => {
      this.refresh()
        .catch(() => {})
        .finally(() => this.monitor());
    }, delay);
  }
  async refresh(fresh = false) {
    if (this.pending) {
      await this.pending;
      if (!fresh) return;
    }
    if (!this.pending)
      this.pending = this.reconcile()
        .catch((e) => {
          this.problem = "Process scan failed. " + e.message;
          this.change();
          throw e;
        })
        .finally(() => {
          this.pending = undefined;
        });
    return this.pending;
  }
  private async reconcile() {
    const { table, listeners } = await scan();
    if (this.closed) return;
    const owners = new Map<number, string>();
    for (const [id, job] of this.jobs) {
      if (
        !table.has(job.root.pid) &&
        job.child.exitCode === null &&
        job.child.signalCode === null
      )
        continue;
      const members = new Set<number>();
      for (const p of job.members)
        if (table.get(p.pid)?.identity === p.identity) members.add(p.pid);
      const anchored = [...members].some(
        (pid) => table.get(pid)?.group === job.root.pid,
      );
      let count = -1;
      while (count !== members.size) {
        count = members.size;
        for (const p of table.values())
          if (
            p.uid === job.root.uid &&
            (members.has(p.parent) || (anchored && p.group === job.root.pid))
          )
            members.add(p.pid);
      }
      job.members = [...members].map((pid) => table.get(pid)!);
      for (const pid of members) owners.set(pid, id);
      if (!members.size) {
        this.jobs.delete(id);
        const success = job.stopping;
        const error = success
          ? undefined
          : job.exit ||
            "Server exited before it could keep listening. Check Logs.";
        this.states.set(id, { status: success ? "Stopped" : "Error", error });
        this.logs.add(id, (error || "Stopped") + "\n");
        continue;
      }
      const p = this.projects.get(id);
      const sockets = listeners.filter((x) => members.has(x.pid));
      const socket =
        sockets.find((x) => x.port === p.port) ||
        sockets.find((x) => x.port !== 9229 && x.port !== 9230);
      const timeout = !socket && Date.now() - job.start > 90000;
      const status = job.stopping
        ? "Stopping"
        : socket
          ? "Running"
          : timeout
            ? "Error"
            : "Starting";
      this.states.set(id, {
        status,
        pid: socket?.pid || job.root.pid,
        actual: socket?.port,
        since: job.start,
        members: job.members.map(({ pid, name }) => ({ pid, name })),
        error: timeout
          ? "No listening port detected. Inspect the logs or stop the command."
          : undefined,
      });
      if (socket && !job.opened && !job.stopping) {
        job.opened = true;
        this.logs.add(id, "Listening on " + socket.port + "\n");
        if (p.autoOpen)
          void this.open(id).catch((e) =>
            this.logs.add(id, e.message + "\n", "err"),
          );
      }
    }
    this.discovery.match(listeners, this.projects.all, owners);
    this.listeners = listeners;
    this.scannedAt = Date.now();
    this.problem = undefined;
    this.change();
  }
  async action(id: string, op: "start" | "stop" | "restart" | "kill") {
    if (this.busy.has(id))
      throw Error("A project operation is already in progress.");
    this.busy.add(id);
    try {
      const p = this.projects.get(id);
      if (op !== "start") await this.stop(id, op === "kill");
      if (op === "restart" || op === "start") await this.start(p);
    } finally {
      this.busy.delete(id);
      this.monitor();
      this.change();
    }
  }
  private async start(p: Project) {
    const id = p.id;
    if (this.closed || this.has(id))
      throw Error("Project already active or LocalDeck is closing.");
    await this.refresh(true);
    if (this.state(id).external)
      throw Error("Already running outside LocalDeck.");
    this.set(id, { status: "Starting" });
    try {
      if ((await directory(p.directory)) !== p.directory)
        throw Error("The project path changed. Reselect its directory.");
      if (!p.command.trim()) throw Error("Specify a startup command.");
      const env = await this.env;
      const check = await checkPort(p.port, this.listeners);
      if (!check.available) {
        const error =
          "Port " +
          p.port +
          " is in use. " +
          check.owner +
          (check.alternative ? " · Try " + check.alternative : "");
        this.set(id, { status: "Port Conflict", error });
        this.logs.add(id, error + "\n", "err");
        throw Error(error);
      }
      if (this.closed) throw Error("LocalDeck is closing.");
      const cmd = startup(p);
      this.logs.add(id, "$ " + cmd + "\n");
      const child = spawn(process.execPath, [this.runner], {
        cwd: p.directory,
        detached: true,
        stdio: ["ignore", "ignore", "ignore", "ipc"],
        env: {
          ...env,
          ELECTRON_RUN_AS_NODE: "1",
          PORT: String(p.port),
          PWD: p.directory,
          FORCE_COLOR: "1",
        },
      });
      child.on("error", (e) => this.logs.add(id, e.message + "\n", "err"));
      child.on("message", (m: { stream: "out" | "err"; text: string }) =>
        this.logs.add(id, m.text, m.stream),
      );
      if (!child.pid) throw Error("Could not launch the process helper.");
      const root = await processTable([child.pid])
        .then((t) => t.get(child.pid!))
        .catch(() => undefined);
      if (!root || root.group !== root.pid || !child.connected) {
        if (child.connected) child.disconnect();
        throw Error("Could not verify the new process group.");
      }
      const job: Job = {
        child,
        root,
        members: [root],
        start: Date.now(),
        opened: false,
        stopping: false,
      };
      this.jobs.set(id, job);
      child.once("exit", (code, sig) => {
        job.exit =
          "Command exited (" + (sig || code) + "). See Logs for details.";
        if (!this.closed) void this.refresh(true).catch(() => {});
      });
      child.send(cmd);
      this.set(id, { status: "Starting", pid: root.pid, since: job.start });
    } catch (e: any) {
      if (this.states.get(id)?.status !== "Port Conflict") {
        this.set(id, { status: "Error", error: e.message });
        this.logs.add(id, e.message + "\n", "err");
      }
      throw e;
    }
  }
  private async stop(id: string, force: boolean) {
    await this.refresh(true);
    const job = this.jobs.get(id);
    if (!job) throw Error("No managed process is running.");
    job.stopping = true;
    const port = this.state(id).actual;
    this.set(id, { ...this.state(id), status: "Stopping" });
    // During graceful termination keep the helper draining stdout until the command exits.
    const targets = job.members.filter((p) => force || p.pid !== job.root.pid);
    await signal(targets.reverse(), force ? "SIGKILL" : "SIGTERM");
    const deadline = Date.now() + 5000;
    while (this.has(id) && Date.now() < deadline) {
      await sleep(160);
      await this.refresh(true);
    }
    if (this.has(id))
      throw Error("Process is still active. Use Force Kill to stop it.");
    if (port) {
      for (let i = 0; i < 10; i++) {
        if ((await checkPort(port, this.listeners)).available) return;
        await sleep(150);
      }
      throw Error("Process stopped but port " + port + " is still occupied.");
    }
  }
  async shutdown(leave: boolean) {
    if (this.closed) return;
    clearTimeout(this.timer);
    while (this.busy.size) await sleep(100);
    if (!leave) {
      const outcomes = await Promise.allSettled(
        [...this.jobs.keys()].map((id) => this.stop(id, false)),
      );
      const failure = outcomes.find((x) => x.status === "rejected");
      if (failure) throw failure.reason;
    }
    this.closed = true;
    clearTimeout(this.timer);
    for (const { child } of this.jobs.values()) {
      if (child.connected) child.disconnect();
      child.unref();
    }
    this.logs.close();
  }
}
