import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { homedir, userInfo } from "node:os";
import { basename, join } from "node:path";
import { readdir } from "node:fs/promises";
const exec = promisify(execFile);
async function output(file: string, args: string[]) {
  try {
    return (
      await exec(file, args, {
        timeout: 5000,
        maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, LC_ALL: "C" },
      })
    ).stdout;
  } catch (e: any) {
    if (e.code === 1 && !e.stderr) return String(e.stdout || "");
    throw e;
  }
}
export interface Proc {
  pid: number;
  parent: number;
  group: number;
  uid: number;
  since: number;
  name: string;
  identity: string;
  executable: string;
}
export async function processTable(pids?: number[]) {
  const table = new Map<number, Proc>();
  const raw = await output("/bin/ps", [
    ...(pids ? ["-ww", "-p", pids.join(",")] : ["-axww"]),
    "-o",
    "pid=,ppid=,pgid=,uid=,lstart=,comm=",
  ]);
  for (const line of raw.split("\n")) {
    const match = line.match(
      /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(.{24})\s+(.+)$/,
    );
    if (!match) continue;
    const [pid, parent, group, uid] = match.slice(1, 5).map(Number);
    const since = Date.parse(match[5]),
      executable = match[6].trim();
    if (Number.isFinite(since))
      table.set(pid, {
        pid,
        parent,
        group,
        uid,
        since,
        name: basename(executable),
        executable,
        identity: [pid, uid, since, group].join(":"),
      });
  }
  return table;
}
export async function sockets() {
  const lines = await output("/usr/sbin/lsof", [
    "-nP",
    "-iTCP",
    "-sTCP:LISTEN",
    "-Fpn",
  ]);
  const rows = new Map<
    string,
    { pid: number; port: number; address: string }
  >();
  let pid = 0;
  for (const line of lines.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    const m = line.match(/^n(.+):(\d+)$/);
    if (pid && m)
      rows.set(pid + ":" + m[2], { pid, port: Number(m[2]), address: m[1] });
  }
  return [...rows.values()];
}
export async function directories(pids: number[]) {
  const map = new Map<number, string>();
  if (!pids.length) return map;
  const raw = await output("/usr/sbin/lsof", [
    "-nP",
    "-a",
    "-p",
    pids.join(","),
    "-d",
    "cwd",
    "-Fpn",
  ]);
  let pid = 0;
  for (const line of raw.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    if (line.startsWith("n/")) map.set(pid, line.slice(1));
  }
  return map;
}
export async function signal(targets: Proc[], signal: NodeJS.Signals) {
  if (!targets.length) return;
  const current = await processTable(targets.map((p) => p.pid));
  for (const p of targets) {
    const now = current.get(p.pid);
    if (
      !now ||
      now.identity !== p.identity ||
      now.uid !== process.getuid!() ||
      now.pid <= 1 ||
      now.pid === process.pid ||
      now.executable !== p.executable
    )
      continue;
    try {
      process.kill(p.pid, signal);
    } catch (e: any) {
      if (e.code !== "ESRCH") throw e;
    }
  }
}
export async function environment() {
  const home = homedir();
  const shell = userInfo().shell || "/bin/zsh";
  const login = await exec(
    shell,
    ["-ilc", 'printf "\\nDECKPATH=%s\\n" "$PATH"'],
    { timeout: 4500, cwd: home },
  )
    .then((x) => x.stdout.match(/^DECKPATH=(.+)$/m)?.[1])
    .catch(() => undefined);
  const nvm = join(home, ".nvm/versions/node");
  const versions = (await readdir(nvm).catch(() => [] as string[])).sort(
    (a, b) => b.localeCompare(a, undefined, { numeric: true }),
  );
  const paths = [
    login,
    process.env.PATH,
    ...[
      ".volta/bin",
      ".bun/bin",
      "Library/pnpm",
      ".local/bin",
      ".local/share/mise/shims",
      ".asdf/shims",
      ".local/share/fnm/aliases/default/bin",
      "Library/Application Support/fnm/aliases/default/bin",
    ].map((p) => join(home, p)),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    ...versions.map((v) => join(nvm, v, "bin")),
    // Some GUI-only installations expose pnpm through the desktop developer runtime.
    join(
      home,
      ".cache/codex-runtimes/codex-primary-runtime/dependencies/bin/fallback",
    ),
  ];
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: paths.filter(Boolean).join(":"),
  };
  for (const key of Object.keys(env))
    if (
      /^(ELECTRON_|npm_|PNPM_SCRIPT|NODE_OPTIONS|NO_COLOR|INIT_CWD)/i.test(key)
    )
      delete env[key];
  return env;
}
export async function openBrowser(browser: string, url: string) {
  await exec("/usr/bin/open", ["-a", browser, url]);
}
