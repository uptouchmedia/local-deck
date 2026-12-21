// Electron integration harness. Only the native picker and consent sheets are automated.
const { app, dialog, BrowserWindow } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const assert = require("node:assert/strict");
const tmp = fs.mkdtempSync(
  path.join(require("node:os").tmpdir(), "localdeck-smoke-"),
);
const root = path.resolve(__dirname, "..");
app.getAppPath = () => root;
app.setPath("userData", tmp);
const fixture = process.env.DECK_NEXT;
dialog.showOpenDialog = async () => ({ filePaths: [fixture] });
dialog.showMessageBox = async (_, o) => {
  assert.ok(
    o.detail.startsWith(fixture + "\n\n") &&
      o.detail.includes("pnpm run dev --port "),
  );
  return { response: 1 };
};
dialog.showErrorBox = (name, why) => {
  console.error(name, why);
  app.exit(1);
};
app.on("browser-window-created", (_, win) => {
  const wc = win.webContents;
  wc.on("console-message", (_, d) => console.log("renderer", d.message));
  wc.once("did-finish-load", async () => {
    const js = (src) => wc.executeJavaScript(src, true);
    const snap = () => js("window.deck.call('snapshot',null)");
    async function until(fn) {
      for (let i = 0; i < 120; i++) {
        if (await fn()) return;
        await wait(250);
      }
      throw Error("Timed out " + fn.toString());
    }
    async function click(label) {
      const expr =
        "Array.from(document.querySelectorAll('button')).find(x=>x.textContent.trim()===" +
        JSON.stringify(label) +
        " || x.title===" +
        JSON.stringify(label) +
        ")";
      await until(() => js("!!(" + expr + ") && !(" + expr + ").disabled"));
      await js("(" + expr + ").click()");
      await wait(300);
    }
    async function capture(name) {
      await wait(350);
      fs.writeFileSync(
        path.join(tmp, name + ".png"),
        (await wc.capturePage()).toPNG(),
      );
    }
    console.log("Smoke artifacts", tmp);
    try {
      await until(async () => (await snap()).scannedAt);
      await capture("overview");
      if (fixture) {
        await click("Add Project");
        await until(() =>
          js(
            "document.querySelector('input[placeholder=\"npm run dev\"]')?.value==='pnpm run dev'",
          ),
        );
        await capture("add");
        await click("Save project");
        await click("Start");
        const ready = async (port) =>
          until(
            async () => (await snap()).projects[0]?.runtime.actual === port,
          );
        await ready(3000);
        await capture("running");
        await click("deck-integrationNext.js");
        await click("Logs");
        await until(() => js("!!document.querySelector('.xterm')"));
        await wait(1500);
        await capture("logs");
        await js(
          "Array.from(document.querySelectorAll('main button')).find(x=>x.textContent==='Settings').click()",
        );
        await wait(400);
        await js(
          `(()=>{const i=document.querySelector('input[type=number]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'3005');i.dispatchEvent(new Event('input',{bubbles:true}))})()`,
        );
        await click("Save & restart");
        await ready(3005);
        await capture("details");
        await click("Stop");
        await until(
          async () => (await snap()).projects[0]?.runtime.status === "Stopped",
        );
        await click("Ports");
        await capture("ports");
      }
      console.log("Electron UI passed");
    } catch (e) {
      console.error(e);
      console.error((await js("document.body.innerText")).slice(0, 700));
      console.error((await snap().catch(() => ({}))).projects);
      await capture("failure");
      process.exitCode = 1;
    }
    app.quit();
  });
});
require("../out/desktop/main.js");
