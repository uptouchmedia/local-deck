import { freePorts } from "./ports.cjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm, access, realpath } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { Database } from "../desktop/services/database";
import { Settings } from "../desktop/services/settings";
import { Projects } from "../desktop/services/projects";
import { detect } from "../desktop/services/detection";
import { Logs } from "../desktop/services/logs";
import { Processes } from "../desktop/services/processes";
import { checkPort, startup } from "../desktop/services/ports";
import { localUrl } from "../shared/url";
import { once } from "node:events";

async function fixture() {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "deck-")));
  const file = join(dir, "test.db");
  const db = new Database(file, process.cwd());
  const projects = new Projects(db),
    settings = new Settings(db),
    logs = new Logs(() => {});
  const service = new Processes(
    projects,
    settings,
    logs,
    join(process.cwd(), "out/desktop/runner.js"),
    () => {},
    async () => {},
  );
  async function wait(fn: () => boolean) {
    for (let i = 0; i < 80; i++) {
      await service.refresh(true);
      if (fn()) return;
      await sleep(250);
    }
    throw Error(
      "Timed out: " +
        JSON.stringify(
          projects.all.map((p) => [
            service.state(p.id),
            logs.read(p.id).slice(-8),
          ]),
        ),
    );
  }
  return {
    dir,
    file,
    db,
    projects,
    settings,
    logs,
    service,
    wait,
    async close() {
      await service.shutdown(false);
      await db.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}
test("detection is static, saved paths unique, preferences persist and removal preserves files", async () => {
  const f = await fixture();
  try {
    const file = join(f.dir, "package.json");
    await writeFile(
      file,
      JSON.stringify({
        name: "sample",
        scripts: { dev: "touch ran && next dev -p 3088" },
        dependencies: { next: "latest" },
      }),
    );
    await writeFile(join(f.dir, "pnpm-lock.yaml"), "");
    const { config } = await detect(f.dir);
    assert.equal(config.framework, "Next.js");
    assert.equal(config.manager, "pnpm");
    assert.equal(config.port, 3088);
    assert.equal(startup(config), "pnpm run dev --port 3088");
    await assert.rejects(access(join(f.dir, "ran")));
    const p = await f.projects.prepare(config);
    await f.projects.save(p);
    await assert.rejects(f.projects.prepare(config), /already registered/);
    await f.settings.update({ layout: "list", recent: p.id });
    const db2 = new Database(f.file, process.cwd()),
      settings2 = new Settings(db2);
    await settings2.load();
    assert.equal(settings2.value.recent, p.id);
    assert.deepEqual(await db2.list(), [p]);
    await db2.close();
    await f.projects.remove(p.id);
    await access(file);
  } finally {
    await f.close();
  }
});
test("local URL restrictions and bounded logs", () => {
  assert.throws(() => localUrl("https://localhost.bad.example", 80));
  assert.equal(
    localUrl("https://localhost:3000/docs", 3005),
    "https://localhost:3005/docs",
  );
  const logs = new Logs(() => {});
  for (let i = 0; i < 3000; i++) logs.add("a", "x".repeat(512));
  assert.ok(logs.read("a").length <= 1024);
  logs.close();
});
test("parallel servers, external listener, conflict, restart, force and failure recovery", async () => {
  const f = await fixture();
  const outside = await mkdtemp(join(tmpdir(), "external-"));
  const external = spawn(
    process.execPath,
    ["-e", "require('http').createServer().listen(0,()=>{})"],
    { cwd: outside, stdio: "ignore" },
  );
  try {
    const { service: s, projects, wait } = f;
    await wait(() => s.listeners.some((x) => x.pid === external.pid));
    const row = s.listeners.find((x) => x.pid === external.pid)!;
    assert.equal(row.kind, "External");
    const make = async (dir: string, port: number, command: string) =>
      projects.prepare({ ...(await detect(dir)).config, port, command });
    const cmd =
      "node -e \"require('http').createServer().listen(+process.env.PORT);console.log('ready')\"";
    let p = await make(f.dir, row.port, cmd);
    await projects.save(p);
    await assert.rejects(s.action(p.id, "start"), /in use/);
    assert.equal(s.state(p.id).status, "Port Conflict");
    const port = (await checkPort(row.port)).alternative!;
    p = { ...p, port };
    await projects.save(p);
    await s.action(p.id, "start");
    await wait(() => s.state(p.id).status === "Running");
    await assert.rejects(s.action(p.id, "start"));
    assert.equal(s.state(p.id).actual, port);
    assert.ok(f.logs.read(p.id).some((x) => x.text.includes("ready")));
    const ext = await make(outside, row.port, cmd);
    await projects.save(ext);
    await s.refresh(true);
    assert.equal(s.state(ext.id).external, true);
    await assert.rejects(s.action(ext.id, "start"));
    const exit = once(external, "exit");
    await s.discovery.stop(row);
    await exit;
    await s.action(ext.id, "start");
    await wait(() => s.state(ext.id).status === "Running");
    const newPort = (await checkPort(port)).alternative!;
    await projects.save({ ...p, port: newPort });
    await s.action(p.id, "restart");
    await wait(() => s.state(p.id).actual === newPort);
    assert.ok((await checkPort(port)).available);
    await s.action(p.id, "kill");
    await s.action(ext.id, "stop");
    assert.ok((await checkPort(row.port)).available);
    await projects.save({ ...p, command: "exit 13" });
    await s.action(p.id, "start");
    await wait(() => s.state(p.id).status === "Error");
    await projects.save(p);
    await s.action(p.id, "start");
    await wait(() => s.state(p.id).actual === p.port);
    await s.action(p.id, "stop");
  } finally {
    if (external.exitCode === null && !external.signalCode) external.kill();
    await f.close();
    await rm(outside, { recursive: true, force: true });
  }
});
test("Next.js on real ports", { skip: !process.env.DECK_NEXT }, async () => {
  const f = await fixture();
  try {
    const { config } = await detect(process.env.DECK_NEXT!);
    assert.equal(config.framework, "Next.js");
    assert.equal(config.manager, "pnpm");
    const ports = await freePorts();
    config.port = ports[0];
    const p = await f.projects.prepare(config);
    await f.projects.save(p);
    for (const port of ports) {
      if (port !== ports[0]) await f.projects.save({ ...p, port });
      await f.service.action(p.id, port === ports[0] ? "start" : "restart");
      await f.wait(() => f.service.state(p.id).actual === port);
      const response = await fetch("http://localhost:" + port);
      assert.match(await response.text(), /LocalDeck integration/);
      assert.ok(f.logs.read(p.id).length > 2);
    }
    await f.service.action(p.id, "stop");
    for (const port of ports) assert.ok((await checkPort(port)).available);
  } finally {
    await f.close();
  }
});
test("leave-running drains pipes and a fresh scan sees an external server", async () => {
  const f = await fixture();
  const { scan } = await import("../desktop/services/discovery");
  let pid: number | undefined;
  try {
    const config = (await detect(f.dir)).config;
    const p = await f.projects.prepare({
      ...config,
      port: (await freePorts(1))[0],
      command:
        "node -e \"setInterval(()=>console.log('tick'),50);require('http').createServer((q,r)=>r.end('live')).listen(0)\"",
    });
    await f.projects.save(p);
    await f.service.action(p.id, "start");
    await f.wait(() => f.service.state(p.id).status === "Running");
    const rt = f.service.state(p.id);
    pid = rt.pid;
    assert.notEqual(rt.actual, p.port);
    await f.service.shutdown(true);
    await f.service.shutdown(true);
    await sleep(300);
    const row = (await scan()).listeners.find((x) => x.pid === pid)!;
    assert.equal(row.kind, "External");
    assert.equal(
      await (await fetch("http://localhost:" + rt.actual)).text(),
      "live",
    );
  } finally {
    if (pid) {
      const current = (await scan()).listeners.find(
        (x) => x.pid === pid && x.cwd === f.dir,
      );
      if (current) await f.service.discovery.stop(current);
    }
    await f.close();
  }
});
test("immediate Stop and Restart catch children that start after the first scan", async () => {
  const f = await fixture();
  try {
    const [port] = await freePorts(1);
    const p = await f.projects.prepare({
      ...(await detect(f.dir)).config,
      port,
      command:
        "node -e \"require('http').createServer().listen(+process.env.PORT,'127.0.0.1')\"",
    });
    await f.projects.save(p);
    await f.service.action(p.id, "start");
    await f.service.action(p.id, "stop");
    assert.equal(f.service.state(p.id).status, "Stopped");
    assert.ok((await checkPort(port)).available);
    await f.service.action(p.id, "start");
    await f.service.action(p.id, "restart");
    await f.wait(() => f.service.state(p.id).actual === port);
    await f.service.action(p.id, "stop");
    assert.ok((await checkPort(port)).available);
  } finally {
    await f.close();
  }
});
test("unresponsive server can be force stopped after a recoverable timeout", async () => {
  const f = await fixture();
  try {
    const [port] = await freePorts(1);
    const p = await f.projects.prepare({
      ...(await detect(f.dir)).config,
      port,
      command:
        "node -e \"process.on('SIGTERM',()=>{});require('http').createServer().listen(+process.env.PORT,'127.0.0.1')\"",
    });
    await f.projects.save(p);
    await f.service.action(p.id, "start");
    await f.wait(() => f.service.state(p.id).actual === port);
    await assert.rejects(f.service.action(p.id, "stop"), /Force Kill/);
    assert.equal(f.service.state(p.id).status, "Error");
    assert.equal(f.service.state(p.id).busy, false);
    await f.service.action(p.id, "kill");
    assert.ok((await checkPort(port)).available);
  } finally {
    for (const p of f.projects.all)
      if (f.service.has(p.id)) await f.service.action(p.id, "kill");
    await f.close();
  }
});
test("runner preserves a burst of output and does not echo the startup command", async () => {
  const f = await fixture();
  try {
    const [port] = await freePorts(1);
    const p = await f.projects.prepare({
      ...(await detect(f.dir)).config,
      port,
      command:
        "DEMO_TOKEN=test-only node -e \"process.stdout.write('x'.repeat(400000));require('http').createServer().listen(+process.env.PORT,'127.0.0.1')\"",
    });
    await f.projects.save(p);
    await f.service.action(p.id, "start");
    await f.wait(() => f.service.state(p.id).status === "Running");
    const entries = f.logs.read(p.id);
    assert.equal(
      entries
        .filter((e) => e.stream === "out")
        .map((e) => e.text)
        .join("").length,
      400000,
    );
    assert.ok(!entries.some((e) => e.text.includes("test-only")));
  } finally {
    await f.close();
  }
});
test("missing project paths fail before any command starts", async () => {
  const f = await fixture();
  try {
    const project = await f.projects.prepare({
      ...(await detect(f.dir)).config,
      command: "exit 1",
    });
    await f.projects.save({ ...project, directory: join(f.dir, "removed") });
    await assert.rejects(f.service.action(project.id, "start"), /ENOENT/);
    assert.equal(f.service.state(project.id).status, "Error");
    assert.equal(f.service.has(project.id), false);
  } finally {
    await f.close();
  }
});
