import { BrowserWindow, Menu, app, dialog } from "electron";
import { join } from "node:path";
import { registerIPC } from "./ipc";
import { Database } from "./services/database";
import { Logs } from "./services/logs";
import { Projects } from "./services/projects";
import { Settings } from "./services/settings";

app.setName("LocalDeck");
const root = app.getAppPath();
const entry = join(root, "dist/index.html");
let win: BrowserWindow | undefined;
let closing = false,
  done = false;
function send(event: string, ...args: unknown[]) {
  if (win && !win.isDestroyed()) win.webContents.send(event, ...args);
}
function createWindow() {
  win = new BrowserWindow({
    width: 1220,
    height: 812,
    minWidth: 900,
    minHeight: 620,
    backgroundColor: "#101115",
    titleBarStyle: "hiddenInset",
    show: false,
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_a, _b, cb) =>
    cb(false),
  );
  win.on("closed", () => {
    win = undefined;
  });
  win.once("ready-to-show", () => win?.show());
  void win.loadFile(entry);
}
async function boot() {
  const db = new Database(
    join(app.getPath("userData"), "localdeck.sqlite"),
    root,
    app.isPackaged
      ? join(process.resourcesPath, "sqlite-worker.js")
      : undefined,
  );
  const projects = new Projects(db),
    settings = new Settings(db);
  await projects.load();
  await settings.load();
  const logs = new Logs((...args) => send("deck:logs", ...args));
  const service = registerIPC(
    projects,
    settings,
    logs,
    entry,
    () => {
      if (!win || win.isDestroyed()) throw Error("Window closed.");
      return win;
    },
    () => closing,
    (patch) => send("deck:change", patch),
  );
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: "appMenu" },
      { role: "editMenu" },
      { role: "windowMenu" },
    ]),
  );
  createWindow();
  void service
    .refresh()
    .catch((error: unknown) =>
      console.warn(
        "Initial process scan failed",
        error instanceof Error ? error.message : "unknown error",
      ),
    )
    .finally(() => service.monitor());
  app.on("activate", () => {
    if (!win) createWindow();
  });
  app.on("before-quit", (event) => {
    if (done) return;
    event.preventDefault();
    if (closing) return;
    closing = true;
    service
      .shutdown(settings.value.quit === "leave")
      .then(async () => {
        await db.close();
        done = true;
        app.quit();
      })
      .catch((e) => {
        closing = false;
        service.monitor();
        if (!win) createWindow();
        dialog.showErrorBox(
          "Could not stop all projects",
          e.message + " Use Force Kill or choose Leave running in Settings.",
        );
      });
  });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    win?.show();
    win?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app
    .whenReady()
    .then(boot)
    .catch((e) => {
      dialog.showErrorBox("LocalDeck failed to start", e.message);
      app.quit();
    });
}
