import { open, realpath, stat, readdir } from "node:fs/promises";
import { constants } from "node:fs";
import { basename, join, isAbsolute } from "node:path";
import { z } from "zod";
import { identify } from "../../shared/frameworks";
import type { Detection, Manager } from "../../shared/types";
export async function directory(path: string) {
  if (!isAbsolute(path)) throw Error("Choose an absolute project directory.");
  const dir = await realpath(path);
  if (!(await stat(dir)).isDirectory()) throw Error("Choose a directory.");
  return dir;
}
// Only inspect known regular files. Reject symlinks in any path component,
// then recheck the descriptor against the canonical path before reading.
async function read(dir: string, file: string) {
  const path = join(dir, file);
  if ((await realpath(path)) !== path) throw Error("Linked file");
  const handle = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size > 1024 * 1024)
      throw Error("File too large or unreadable");
    const current = await stat(path);
    if (
      current.ino !== info.ino ||
      current.dev !== info.dev ||
      (await realpath(path)) !== path
    )
      throw Error("File changed during detection");
    const { buffer, bytesRead } = await handle.read(
      Buffer.alloc(info.size),
      0,
      info.size,
      0,
    );
    return buffer.toString("utf8", 0, bytesRead);
  } finally {
    await handle.close();
  }
}
const metadata = z.object({
  name: z.string().optional(),
  packageManager: z.string().optional(),
  scripts: z.record(z.string(), z.string()).optional(),
  dependencies: z.record(z.string(), z.unknown()).optional(),
  devDependencies: z.record(z.string(), z.unknown()).optional(),
});
function managerFor(declared: string | undefined, files: Set<string>): Manager {
  const name = declared?.split("@")[0];
  if (name === "pnpm" || name === "npm" || name === "yarn" || name === "bun")
    return name;
  if (files.has("pnpm-lock.yaml")) return "pnpm";
  if (files.has("yarn.lock")) return "yarn";
  if (files.has("bun.lockb") || files.has("bun.lock")) return "bun";
  return "npm";
}
async function serverPort(dir: string, files: Set<string>) {
  for (const file of [
    "server.js",
    "app.js",
    "index.js",
    "src/main.ts",
    "src/index.ts",
  ]) {
    if (!files.has(file.split("/")[0])) continue;
    const text = await read(dir, file).catch(() => "");
    const value = text.match(
      /(?:\.listen\(\s*|(?:const|let|var)\s+port\s*=\s*)(?:process\.env\.PORT\s*(?:\|\||\?\?)\s*)?(\d+)/i,
    );
    if (value) return Number(value[1]);
  }
}
export async function detect(path: string): Promise<Detection> {
  const dir = await directory(path);
  const entries = await readdir(dir, { withFileTypes: true });
  const files = new Set(
    entries.filter((x) => x.isFile() || x.isDirectory()).map((x) => x.name),
  );
  let pkg: z.infer<typeof metadata> = {},
    warning: string | undefined;
  try {
    pkg = metadata.parse(JSON.parse(await read(dir, "package.json")));
  } catch {
    warning =
      "No readable package.json. Review the settings and enter a startup command.";
  }
  const deps = { ...pkg.devDependencies, ...pkg.dependencies };
  const scripts = Object.keys(pkg.scripts ?? {}).filter(
    (k) => /^[\w:.-]+$/.test(k) && !k.startsWith("-"),
  );
  const script = ["dev", "start:dev", "serve", "start"].find((x) =>
    scripts.includes(x),
  );
  const line = script ? (pkg.scripts?.[script] ?? "") : "";
  const manager = managerFor(pkg.packageManager, files);
  const config = (name: string) =>
    [...files].find(
      (x) => x.startsWith(name + ".config.") && /\.[cm]?[jt]s$/.test(x),
    );
  const adapter = identify({
    files,
    config,
    has: (k) => Object.hasOwn(deps, k),
    script: line,
  });
  let port = adapter.port;
  if (adapter.config) {
    const conf =
      adapter.config === "angular" ? "angular.json" : config(adapter.config);
    if (conf && files.has(conf)) {
      const value = (await read(dir, conf).catch(() => "")).match(
        /\bport["']?\s*:\s*(\d+)/i,
      );
      if (value) port = Number(value[1]);
    }
  } else if (!adapter.flag) port = (await serverPort(dir, files)) ?? port;
  const explicit = line.match(/(?:--port[= ]+|-p\s+|\bPORT=)(\d+)/);
  if (explicit) port = Number(explicit[1]);
  if (port < 1 || port > 65535) port = adapter.port;
  const entry = ["server.js", "index.js", "app.js"].find((x) => files.has(x));
  let command = entry ? "node " + entry : "";
  if (script) command = manager + " run " + script;
  return {
    scripts,
    warning,
    config: {
      directory: dir,
      name: pkg.name || basename(dir),
      framework: adapter.name,
      manager,
      port,
      command,
      url: "http://localhost:" + port,
      autoOpen: false,
      envNames: [],
    },
  };
}
