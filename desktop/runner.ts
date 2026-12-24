// Keep draining both pipes after disconnect so "leave running" remains safe.
import { spawn } from "node:child_process";
process.once("message", (command: string) => {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn("/bin/sh", ["-c", command], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const pipes = [child.stdout, child.stderr];
  let blocked = false;
  function resume() {
    blocked = false;
    for (const pipe of pipes) pipe.resume();
  }
  process.on("disconnect", resume);
  process.on("error", resume);
  function send(stream: "out" | "err", text: string) {
    if (!process.connected) return;
    const ready = process.send!({ stream, text }, () => {
      if (blocked) resume();
    });
    if (!ready) {
      blocked = true;
      for (const pipe of pipes) pipe.pause();
    }
  }
  child.stdout.setEncoding("utf8").on("data", (chunk) => send("out", chunk));
  child.stderr.setEncoding("utf8").on("data", (chunk) => send("err", chunk));
  child.on("error", (error) => send("err", error.message));
  child.on("close", (code) => {
    process.exitCode = code ?? 1;
    if (process.connected) process.disconnect();
  });
});
