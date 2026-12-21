import { open, realpath, stat, readdir } from "node:fs/promises";
import { basename, join, isAbsolute } from "node:path";
import type { Detection, Manager } from "../../shared/types";
export async function directory(path: string) {
  if (!isAbsolute(path)) throw Error("Choose an absolute project directory.");
  const dir = await realpath(path);
  if (!(await stat(dir)).isDirectory()) throw Error("Choose a directory.");
  return dir;
}
async function read(dir: string, file: string) {
  const path = join(dir, file);
  const info = await stat(path);
  if (!info.isFile() || info.size > 1024 * 1024)
    throw Error("File too large or unreadable");
  const handle = await open(path, "r");
  try {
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
export async function detect(path: string): Promise<Detection> {
  const dir = await directory(path),
    files = new Set(await readdir(dir));
  let pkg: Record<string, any> = {},
    warning: string | undefined;
  try {
    pkg = JSON.parse(await read(dir, "package.json"));
    if (!pkg || typeof pkg !== "object") throw Error();
  } catch {
    pkg = {};
    warning =
      "No readable package.json. Review the settings and enter a startup command.";
  }
  const deps = { ...pkg.devDependencies, ...pkg.dependencies };
  const scripts = Object.keys(pkg.scripts || {}).filter(
    (k) =>
      /^[\w:.-]+$/.test(k) &&
      !k.startsWith("-") &&
      typeof pkg.scripts[k] === "string",
  );
  const script = ["dev", "start:dev", "serve", "start"].find((x) =>
    scripts.includes(x),
  );
  const line = script ? String(pkg.scripts[script]) : "";
  const declared = String(pkg.packageManager).split("@")[0];
  const manager: Manager = ["npm", "pnpm", "yarn", "bun"].includes(declared)
    ? (declared as Manager)
    : files.has("pnpm-lock.yaml")
      ? "pnpm"
      : files.has("yarn.lock")
        ? "yarn"
        : files.has("bun.lockb") || files.has("bun.lock")
          ? "bun"
          : "npm";
  const config = (name: string) =>
    [...files].find(
      (x) => x.startsWith(name + ".config.") && /\.[cm]?[jt]s$/.test(x),
    );
  const framework =
    deps.next || config("next") || /\bnext dev/.test(line)
      ? "Next.js"
      : deps.nuxt || config("nuxt")
        ? "Nuxt"
        : deps["@angular/core"] || files.has("angular.json")
          ? "Angular"
          : deps["@nestjs/core"]
            ? "NestJS"
            : deps.vue
              ? "Vue"
              : deps.vite || config("vite") || /\bvite\b/.test(line)
                ? deps.react
                  ? "React + Vite"
                  : "Vite"
                : deps.express
                  ? "Express"
                  : "Node.js";
  const vite = deps.vite || config("vite") || /\bvite\b/.test(line);
  let port =
    framework === "Angular"
      ? 4200
      : framework === "Vue" && !vite
        ? 8080
        : vite && ["Vue", "Vite", "React + Vite"].includes(framework)
          ? 5173
          : 3000;
  const conf =
    framework === "Angular"
      ? "angular.json"
      : framework === "Nuxt"
        ? config("nuxt")
        : ["Vue", "React + Vite", "Vite"].includes(framework)
          ? config("vite")
          : undefined;
  if (conf && files.has(conf)) {
    const value = (await read(dir, conf).catch(() => "")).match(
      /["']?port["']?\s*:\s*(\d+)/i,
    );
    if (value) port = Number(value[1]);
  }
  if (["Express", "NestJS", "Node.js"].includes(framework)) {
    const main = [
      "server.js",
      "app.js",
      "index.js",
      "src/main.ts",
      "src/index.ts",
    ].find((x) => files.has(x.split("/")[0]));
    if (main) {
      const value = (await read(dir, main).catch(() => "")).match(
        /(?:\.listen\(\s*|(?:const|let|var)\s+port\s*=\s*)(?:process\.env\.PORT\s*(?:\|\||\?\?)\s*)?(\d+)/i,
      );
      if (value) port = Number(value[1]);
    }
  }
  const explicit = line.match(/(?:--port[= ]+|-p\s+|\bPORT=)(\d+)/);
  if (explicit) port = Number(explicit[1]);
  if (port < 1 || port > 65535) port = 3000;
  const entry = ["server.js", "index.js", "app.js"].find((x) => files.has(x));
  const command = script
    ? manager + " run " + script
    : entry
      ? "node " + entry
      : "";
  return {
    scripts,
    warning,
    config: {
      directory: dir,
      name: (typeof pkg.name === "string" && pkg.name) || basename(dir),
      framework,
      manager,
      port,
      command,
      url: "http://localhost:" + port,
      autoOpen: false,
    },
  };
}
