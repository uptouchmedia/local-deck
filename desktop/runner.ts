// This detached Node helper drains both pipes even if the desktop disconnects.
import { spawn } from "node:child_process";
let writable = true;
process.on("error", () => {
  writable = false;
});
function send(stream: string, text: string) {
  if (!process.connected || !writable) return;
  writable = process.send!({ stream, text }, (err: Error | null) => {
    if (!err) writable = true;
  });
}
process.once("message", (command: string) => {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn("/bin/sh", ["-c", command], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.setEncoding("utf8").on("data", (chunk) => send("out", chunk));
  child.stderr.setEncoding("utf8").on("data", (chunk) => send("err", chunk));
  child.on("error", (e) => send("err", e.message));
  child.on("close", (code) => {
    process.exitCode = code ?? 1;
    if (process.connected) process.disconnect();
  });
});
