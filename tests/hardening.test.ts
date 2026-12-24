import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import {
  mkdtemp,
  readFile,
  mkdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { Database } from "../desktop/services/database";
import { detect } from "../desktop/services/detection";
import { Discovery } from "../desktop/services/discovery";
import { Logs } from "../desktop/services/logs";
import { projectEnvironment, type Proc } from "../desktop/services/macos";
import { startup } from "../desktop/services/ports";
import { ProcessTree } from "../desktop/services/tree";
import { schemas } from "../desktop/contracts";
import { changes } from "../desktop/updates";
import { commandSummary } from "../shared/privacy";
import { mergeLogs } from "../shared/logs";
import type { Project, Listener, Snapshot, LogEntry } from "../shared/types";

const project: Project = {
  id: randomUUID(),
  name: "test",
  directory: "/work",
  framework: "Next.js",
  command: "pnpm run dev",
  manager: "pnpm",
  url: "http://localhost:4107",
  port: 4107,
  autoOpen: false,
  envNames: [],
};
function row(pid: number, port: number): Listener {
  return {
    pid,
    port,
    key: pid + ":" + port,
    kind: "External",
    cwd: project.directory,
    name: "node",
    since: 10,
    address: "*",
  };
}
test("ownership prefers a unique port + directory, never just the first process", () => {
  const discovery = new Discovery();
  const helper = row(100, 3099),
    app = row(101, 4107),
    other = row(102, 4107);
  other.cwd = "/other";
  discovery.match([helper, other, app], [project], new Map());
  assert.equal(discovery.external.get(project.id), app);
  assert.equal(helper.projectId, undefined);
  assert.equal(other.projectId, undefined);
  discovery.match([helper, other], [project], new Map());
  assert.equal(discovery.external.size, 0);
  const duplicate = row(103, 4107);
  discovery.match([helper, app, duplicate], [project], new Map());
  assert.equal(discovery.external.size, 0);
  discovery.associate(helper.key, project.id);
  discovery.match([helper, app], [project], new Map());
  assert.equal(discovery.external.get(project.id), helper);
  assert.equal(app.projectId, undefined);
  discovery.match([app], [project], new Map());
  assert.equal(discovery.external.get(project.id), app);
});
test("process tree keeps verified descendants and rejects recycled PIDs and unrelated users", () => {
  const root: Proc = {
    pid: 11,
    parent: 1,
    group: 11,
    uid: 10,
    since: 1,
    name: "runner",
    identity: "original",
    executable: "runner",
  };
  const child = { ...root, pid: 12, identity: "child", parent: 11, group: 12 };
  const other = { ...root, pid: 13, uid: 20, identity: "other" };
  const tree = (p: Proc) =>
    new ProcessTree(
      new Map([
        [11, p],
        [12, child],
        [13, other],
      ]),
      [row(12, 4107)],
    );
  assert.deepEqual(tree(root).collect(root, [root]).members, [root, child]);
  assert.deepEqual(
    tree({ ...root, identity: "replacement" }).collect(root, [root]).members,
    [],
  );
});
test("environment is opt-in, reserves runtime control variables and hides credential previews", () => {
  const env = projectEnvironment(
    "/bin",
    ["FEATURE", "NODE_OPTIONS", "DYLD_ROOT_PATH"],
    "/tools",
    {
      FEATURE: "on",
      UNRELATED_TOKEN: "private",
      NODE_OPTIONS: "unwanted",
      DYLD_ROOT_PATH: "unwanted",
    },
  );
  assert.deepEqual(env, { PATH: "/bin:/tools", FEATURE: "on" });
  for (const command of [
    "TOKEN=private node server",
    "dev --password private",
    "dev https://user:private@localhost",
  ])
    assert.ok(!commandSummary(command).includes("private"));
  assert.equal(commandSummary("npm run dev"), "npm run dev");
});
test("invalid IPC payloads and privileged environment names are rejected", () => {
  const { id, ...config } = project;
  assert.ok(
    !schemas.action.safeParse({ op: "start", id, command: "unexpected" })
      .success,
  );
  assert.ok(!schemas.settings.safeParse({ interval: 0 }).success);
  assert.ok(
    !schemas.save.safeParse({
      config: { ...config, envNames: ["NODE_OPTIONS"] },
      restart: false,
    }).success,
  );
  assert.ok(schemas.save.safeParse({ config, restart: false }).success);
});
test("every supported framework and package manager has static defaults", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "deck-detect-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cases: [string, string[], number][] = [
    ["Next.js", ["next"], 3000],
    ["React + Vite", ["vite", "react"], 5173],
    ["Vite", ["vite"], 5173],
    ["Vue", ["vue"], 8080],
    ["Vue", ["vue", "vite"], 5173],
    ["Nuxt", ["nuxt"], 3000],
    ["Angular", ["@angular/core"], 4200],
    ["NestJS", ["@nestjs/core"], 3000],
    ["Express", ["express"], 3000],
    ["Node.js", [], 3000],
  ];
  for (const [framework, deps, port] of cases) {
    for (const manager of ["pnpm", "npm", "yarn", "bun"]) {
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify({
          packageManager: manager + "@1",
          dependencies: Object.fromEntries(deps.map((x) => [x, "1"])),
          scripts: { dev: "dev" },
        }),
      );
      const { config } = await detect(dir);
      assert.deepEqual(
        [config.framework, config.port, config.manager],
        [framework, port, manager],
      );
      assert.equal(config.command, manager + " run dev");
      const flag = !["NestJS", "Express", "Node.js"].includes(framework);
      assert.equal(
        startup(config),
        config.command +
          (flag ? (manager === "npm" ? " --" : "") + " --port " + port : ""),
      );
    }
  }
});
test("port templates and explicit flags are updated exactly once", () => {
  assert.equal(
    startup({
      ...project,
      command: "node app --listen {port}",
      framework: "Express",
    }),
    "node app --listen 4107",
  );
  assert.equal(
    startup({ ...project, command: "next dev -p 3000" }),
    "next dev -p 4107",
  );
  assert.equal(
    startup({ ...project, command: "npm run dev -- --port=3000" }),
    "npm run dev -- --port=4107",
  );
});
test("detection tries existing entry files, ignores linked files and directories", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "deck-files-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "project");
  await mkdir(dir);
  await writeFile(join(root, "package.json"), '{"name":"outside"}');
  await symlink(join(root, "package.json"), join(dir, "package.json"));
  await writeFile(join(root, "index.ts"), "app.listen(4444)");
  await symlink(root, join(dir, "src"));
  const linked = await detect(dir);
  assert.ok(linked.warning);
  assert.equal(linked.config.port, 3000);
  assert.equal(linked.config.name, "project");
  await rm(join(dir, "src"));
  await mkdir(join(dir, "src"));
  await writeFile(join(dir, "src/index.ts"), "app.listen(4107)");
  assert.equal((await detect(dir)).config.port, 4107);
  await assert.rejects(detect(join(root, "missing")));
});
test("subscriptions send only live entries for the selected project and merge overlapping history", async () => {
  const events: { id: string; entries: LogEntry[] }[] = [];
  const logs = new Logs((id, entries) => events.push({ id, entries }));
  logs.add("a", "first");
  logs.watch("a");
  logs.add("a", "second");
  logs.add("b", "quiet");
  await sleep(170);
  assert.deepEqual(
    events.map((e) => [e.id, e.entries.length]),
    [["a", 1]],
  );
  assert.deepEqual(
    mergeLogs(logs.read("a"), events[0].entries).map((e) => e.text),
    ["first", "second"],
  );
  logs.watch(null);
  logs.add("a", "third");
  await sleep(150);
  assert.equal(events.length, 1);
  logs.close();
});
test("idle scans do not produce renderer updates", () => {
  const snapshot: Snapshot = {
    projects: [],
    listeners: [],
    prefs: {
      layout: "grid",
      recent: "",
      interval: 4,
      browser: "",
      tools: "",
      quit: "stop",
    },
    scannedAt: 1,
  };
  assert.equal(changes(snapshot, { ...snapshot, scannedAt: 2 }), undefined);
  assert.deepEqual(
    changes(snapshot, { ...snapshot, scannedAt: 3, problem: "offline" }),
    { problem: "offline", scannedAt: 3 },
  );
});
test("version one SQLite registrations survive migration and reopen", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "deck-upgrade-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "old.sqlite");
  const old = new DatabaseSync(file);
  old.exec(await readFile("migrations/001.sql", "utf8"));
  old
    .prepare("INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?)")
    .run(
      project.id,
      project.name,
      project.directory,
      project.framework,
      project.manager,
      project.command,
      project.port,
      project.url,
      0,
    );
  old.close();
  for (let n = 0; n < 2; n++) {
    const db = new Database(file, process.cwd());
    try {
      assert.deepEqual(await db.list(), [
        { ...project, envNames: n ? ["FEATURE"] : [] },
      ]);
      await db.save({ ...project, envNames: ["FEATURE"] });
    } finally {
      await db.close();
    }
  }
});
