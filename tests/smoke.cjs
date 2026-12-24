// Electron integration harness. Only the native picker and consent sheets are automated.
const { app, dialog } = require("electron");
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
const { freePorts } = require("./ports.cjs");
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
  wc.on("console-message", (event) => console.log("renderer", event.message));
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
      await assert.rejects(
        js("window.deck.call('action',{op:'invalid',id:'bad'})"),
      );
      await assert.rejects(js("window.deck.call('detect','/')"));
      await assert.rejects(js("window.deck.call('settings',{tools:'/tmp'})"));
      assert.equal(await js("typeof window.require"), "undefined");
      win.setSize(900, 620);
      const changePort = async (port) =>
        js(
          `(()=>{const i=document.querySelector('input[type=number]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,String(${port}));i.dispatchEvent(new Event('input',{bubbles:true}))})()`,
        );

      if (fixture) {
        await click("Add Project");
        await until(() =>
          js(
            "document.querySelector('input[placeholder=\"npm run dev\"]')?.value==='pnpm run dev'",
          ),
        );
        const [startPort, nextPort] = await freePorts();
        const blocker = require("node:net").createServer();
        blocker.listen(0, "127.0.0.1");
        await require("node:events").once(blocker, "listening");
        try {
          await changePort(blocker.address().port);
          await until(() =>
            js("!!document.querySelector('[role=dialog] .warn')"),
          );
          assert.ok(
            await js(
              `(()=>{const d=document.querySelector('[role=dialog]');d.scrollTop=d.scrollHeight;return getComputedStyle(d).overflowY==='auto'&&d.querySelector('button[type=submit]').getBoundingClientRect().bottom<=d.getBoundingClientRect().bottom})()`,
            ),
          );
          await capture("add");
          await changePort(startPort);
          await click("Save project");
          await click("Start");
          const ready = async (port) =>
            until(
              async () => (await snap()).projects[0]?.runtime.actual === port,
            );
          await ready(startPort);
          await capture("running");
          await click("deck-integrationNext.js");
          await click("Logs");
          await until(() => js("!!document.querySelector('.xterm')"));
          await until(async () => {
            const id = (await snap()).projects[0].id;
            return js(
              `window.deck.call("logs","${id}").then(lines=>lines.some(line=>line.text.includes("Listening on ")))`,
            );
          });
          await capture("logs");
          await js(
            "Array.from(document.querySelectorAll('main button')).find(x=>x.textContent==='Settings').click()",
          );
          await wait(400);
          await changePort(nextPort);
          await click("Save & restart");
          await ready(nextPort);
          await capture("details");
          await click("Stop");
          await until(
            async () =>
              (await snap()).projects[0]?.runtime.status === "Stopped",
          );
          await click("Ports");
          await capture("ports");
          await until(() => js("!!document.querySelector('table')"));
          assert.equal(
            await js(
              "getComputedStyle(document.querySelector('table').parentElement).overflowX",
            ),
            "auto",
          );
        } finally {
          blocker.close();
        }
      }
      console.log("Electron UI passed");
    } catch (e) {
      console.error(e);
      // Do not dump project settings or unrelated listener metadata to CI logs.
      await capture("failure");
      app.once("will-quit", () => {
        process.exitCode = 1;
      });
      process.exitCode = 1;
    }
    app.quit();
  });
});
require("../out/desktop/main.js");
