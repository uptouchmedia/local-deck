import { BrowserWindow, app, dialog, ipcMain, shell } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Requests } from "../shared/types";
import { localUrl } from "../shared/url";
import { detect } from "./services/detection";
import { Logs } from "./services/logs";
import { openBrowser } from "./services/macos";
import { checkPort, startup } from "./services/ports";
import { Processes } from "./services/processes";
import { Projects } from "./services/projects";
import { Settings } from "./services/settings";

import type { Snapshot } from "../shared/types";
import { schemas } from "./contracts";
import { changes } from "./updates";
export function registerIPC(
  projects: Projects,
  settings: Settings,
  logs: Logs,
  entry: string,
  window: () => BrowserWindow,
  isClosing: () => boolean,
  notify: (patch: Partial<Snapshot>) => void,
) {
  let previous: Snapshot | undefined;
  function change() {
    const now = service.snapshot();
    const patch = changes(previous, now);
    previous = now;
    if (patch) notify(patch);
  }
  const service = new Processes(
    projects,
    settings,
    logs,
    app.isPackaged
      ? join(process.resourcesPath, "runner.js")
      : join(__dirname, "runner.js"),
    change,
    (id) => open({ id }),
  );
  const dirs = new Set<string>(),
    browsers = new Set<string>();
  function listener(key: string) {
    const row = service.listeners.find((x) => x.key === key);
    if (!row) throw Error("Listener is no longer available.");
    return row;
  }
  async function open({ id, key }: Requests["open"][0]) {
    const row = key ? listener(key) : undefined;
    const project = id
      ? projects.get(id)
      : row?.projectId
        ? projects.get(row.projectId)
        : undefined;
    const port = row?.port || (id && service.state(id).actual);
    if (!port) throw Error("No running server detected.");
    const url = localUrl(project?.url || "http://localhost", port);
    if (settings.value.browser) await openBrowser(settings.value.browser, url);
    else await shell.openExternal(url);
  }
  async function confirm(message: string, detail: string, action: string) {
    return (
      (
        await dialog.showMessageBox(window(), {
          type: "warning",
          message,
          detail,
          buttons: ["Cancel", action],
          defaultId: 0,
          cancelId: 0,
        })
      ).response === 1
    );
  }
  async function pick(browser = false) {
    const { filePaths } = await dialog.showOpenDialog(
      window(),
      browser
        ? {
            title: "Choose a web browser",
            defaultPath: "/Applications",
            properties: ["openFile"],
            filters: [{ name: "Browser", extensions: ["app"] }],
          }
        : { title: "Choose project directory", properties: ["openDirectory"] },
    );
    const path = filePaths[0];
    if (!path) return null;
    (browser ? browsers : dirs).add(path);
    return path;
  }
  const handlers: {
    [K in keyof Requests]: (input: Requests[K][0]) => Promise<Requests[K][1]>;
  } = {
    snapshot: async () => service.snapshot(),
    refresh: () => service.refresh(true),
    folder: () => pick(),
    browser: () => pick(true),
    detect: async (path) => {
      if (
        !dirs.has(path) &&
        !projects.all.some((p) => p.directory === path) &&
        !service.listeners.some((p) => p.cwd === path && p.kind === "External")
      )
        throw Error("Choose the directory with the folder picker first.");
      return detect(path);
    },
    save: async ({ id, config, restart }) => {
      const p = await projects.prepare(config, id);
      const old = id ? projects.get(id) : undefined;
      if (id && service.isBusy(id))
        throw Error("Wait until the current operation finishes.");
      if (old && service.has(old.id) && old.directory !== p.directory)
        throw Error("Stop this project before changing its directory.");
      if (old && old.port !== p.port) {
        const result = await checkPort(p.port, service.listeners, id);
        if (!result.available)
          throw Error(
            "Port in use by " +
              result.owner +
              ". Try " +
              result.alternative +
              ".",
          );
      }
      if (
        !old ||
        old.command !== p.command ||
        JSON.stringify(old.envNames) !== JSON.stringify(p.envNames) ||
        old.directory !== p.directory ||
        old.framework !== p.framework ||
        restart
      ) {
        if (
          !(await confirm(
            restart
              ? "Save and restart " + p.name + "?"
              : "Allow this startup command?",
            p.directory +
              "\n\n" +
              startup(p) +
              (p.envNames.length
                ? "\nInherited names: " + p.envNames.join(", ")
                : "") +
              "\n\nOnly approve projects you trust. Startup scripts run with your account permissions.",
            restart ? "Save and Restart" : "Save Project",
          ))
        )
          return null;
      }
      await projects.save(p);
      if (!service.has(p.id)) service.resetState(p.id);
      change();
      if (restart) await service.action(p.id, "restart");
      await service.refresh(true);
      return p.id;
    },
    remove: async (id) => {
      const p = projects.get(id);
      if (service.isBusy(id) || service.has(id))
        throw Error("Stop this project before removing it.");
      if (
        !(await confirm(
          "Remove " + p.name + "?",
          "Only its LocalDeck registration is removed. All files stay on disk.",
          "Remove",
        ))
      )
        return false;
      await projects.remove(id);
      service.forget(id);
      await service.refresh(true);
      return true;
    },
    settings: async (prefs) => {
      if (prefs.browser && !browsers.has(prefs.browser))
        throw Error("Select a browser application first.");
      if (prefs.tools && !dirs.has(prefs.tools))
        throw Error("Choose a tools folder first.");
      if (
        prefs.tools &&
        !(await confirm(
          "Allow tools from this folder?",
          prefs.tools +
            "\nLocalDeck will look here for commands missing from your PATH.",
          "Allow",
        ))
      )
        return;
      await settings.update(prefs);
      service.monitor();
      change();
    },
    port: ({ port, id }) => checkPort(port, service.listeners, id),
    action: async ({ id, op }) => {
      if (
        op === "kill" &&
        !(await confirm(
          "Force kill " + projects.get(id).name + "?",
          "Verified managed processes will stop immediately. Unsaved state may be lost.",
          "Force Kill",
        ))
      )
        return;
      await service.action(id, op);
    },
    watch: async (id) => logs.watch(id === null ? null : projects.get(id).id),
    logs: async (id) => logs.read(projects.get(id).id),
    clear: async (id) => logs.clear(projects.get(id).id),
    open,
    stopExternal: async (key) => {
      const row = listener(key);
      if (row.kind !== "External") throw Error("This process is protected.");
      if (
        !(await confirm(
          "Stop external process " + row.name + "?",
          "PID " +
            row.pid +
            " · Port " +
            row.port +
            "\n" +
            row.cwd +
            "\n\nThis sends SIGTERM to this process, including any other ports it serves.",
          "Stop Process",
        ))
      )
        return;
      await service.discovery.stop(row);
      await service.refresh(true);
    },
    associate: async ({ id, key }) => {
      if (listener(key).kind !== "External")
        throw Error("Select an external development process.");
      projects.get(id);
      service.discovery.associate(key, id);
      await service.refresh(true);
    },
  };
  let writing = false;
  ipcMain.handle(
    "deck:request",
    async (event, name: keyof Requests, raw: unknown) => {
      if (
        event.sender !== window().webContents ||
        event.senderFrame !== event.sender.mainFrame ||
        event.senderFrame.url !== pathToFileURL(entry).href ||
        typeof name !== "string" ||
        !Object.hasOwn(schemas, name)
      )
        throw Error("Invalid desktop request.");
      const result = schemas[name].safeParse(raw);
      if (!result.success)
        throw Error(
          result.error.issues
            .map((i) => i.path.join(".") + " " + i.message)
            .join(", "),
        );
      const mutation = ["save", "remove", "action", "stopExternal"].includes(
        name,
      );
      if (mutation && (isClosing() || writing))
        throw Error("Finish the current change first.");
      const lock = name === "save" || name === "remove";
      if (lock) writing = true;
      try {
        return await (handlers[name] as (x: unknown) => Promise<unknown>)(
          result.data,
        );
      } finally {
        if (lock) writing = false;
      }
    },
  );
  return service;
}
