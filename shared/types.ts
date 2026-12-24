export type Manager = "npm" | "pnpm" | "yarn" | "bun";
export interface ProjectConfig {
  name: string;
  directory: string;
  framework: string;
  manager: Manager;
  command: string;
  port: number;
  url: string;
  autoOpen: boolean;
  envNames: string[];
}
export interface Project extends ProjectConfig {
  id: string;
}
export type Status =
  "Running" | "Starting" | "Stopping" | "Stopped" | "Error" | "Port Conflict";
export type Runtime = {
  status: Status;
  pid?: number;
  actual?: number;
  since?: number;
  error?: string;
  external?: boolean;
  listenerKey?: string;
  candidates?: number;
  busy?: boolean;
  members?: { pid: number; name: string }[];
};
export type Listener = {
  key: string;
  pid: number;
  port: number;
  name: string;
  cwd?: string;
  since: number;
  kind: "Managed" | "External" | "Service";
  projectId?: string;
  address: string;
};
export type Preferences = {
  layout: "grid" | "list";
  recent: string;
  interval: number;
  browser: string;
  tools: string;
  quit: "stop" | "leave";
};
export type Item = Project & { runtime: Runtime };
export type Snapshot = {
  projects: Item[];
  prefs: Preferences;
  listeners: Listener[];
  problem?: string;
  scannedAt: number;
};
export type Detection = {
  config: ProjectConfig;
  scripts: string[];
  warning?: string;
};
export type LogEntry = {
  at: number;
  stream: "out" | "err" | "system";
  text: string;
  seq: number;
};
export type PortResult = {
  available: boolean;
  owner?: string;
  alternative?: number;
};
export interface Requests {
  snapshot: [null, Snapshot];
  refresh: [null, void];
  folder: [null, string | null];
  browser: [null, string | null];
  detect: [string, Detection];
  save: [
    { id?: string; config: ProjectConfig; restart: boolean },
    string | null,
  ];
  remove: [string, boolean];
  settings: [Partial<Preferences>, void];
  port: [{ port: number; id?: string }, PortResult];
  action: [{ id: string; op: "start" | "stop" | "restart" | "kill" }, void];
  logs: [string, LogEntry[]];
  watch: [string | null, LogEntry[]];
  clear: [string, void];
  open: [{ id?: string; key?: string }, void];
  stopExternal: [string, void];
  associate: [{ id: string; key: string }, void];
}
export type Bridge = {
  call: <K extends keyof Requests>(
    key: K,
    data: Requests[K][0],
  ) => Promise<Requests[K][1]>;
  onChange: (fn: (patch: Partial<Snapshot>) => void) => () => void;
  onLogs: (fn: (id: string, entries: LogEntry[]) => void) => () => void;
};
