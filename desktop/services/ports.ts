import { createServer } from "node:net";
import type { Listener, PortResult, ProjectConfig } from "../../shared/types";
import { sockets } from "./macos";
async function canBind(port: number) {
  return new Promise<boolean>((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen({ port, exclusive: true }, () =>
      server.close(() => resolve(true)),
    );
  });
}
export async function checkPort(
  port: number,
  rows: Listener[] = [],
  ownId?: string,
): Promise<PortResult> {
  const list = await sockets();
  const used = list.filter((s) => s.port === port);
  const other = used.find(
    (s) =>
      !ownId ||
      !rows.some(
        (r) =>
          r.pid === s.pid &&
          r.port === port &&
          r.kind === "Managed" &&
          r.projectId === ownId,
      ),
  );
  if (!other && (used.length || (await canBind(port))))
    return { available: true };
  const owner = rows.find((s) => s.pid === other?.pid);
  let alternative: number | undefined;
  for (let i = 1; i <= 50; i++) {
    const n = port + i > 65535 ? 3000 + i : port + i;
    if (!list.some((s) => s.port === n) && (await canBind(n))) {
      alternative = n;
      break;
    }
  }
  return {
    available: false,
    owner: other
      ? (owner?.name || "Process") + " · PID " + other.pid
      : "Unavailable on this host",
    alternative,
  };
}
export function startup(p: ProjectConfig) {
  const cmd = p.command.trim();
  if (cmd.includes("{port}")) return cmd.replaceAll("{port}", String(p.port));
  if (
    !["Next.js", "Vite", "React + Vite", "Vue", "Angular", "Nuxt"].includes(
      p.framework,
    )
  )
    return cmd;
  if (/(?:--port[= ]+|-p\s+)\d+/.test(cmd))
    return cmd.replace(/(--port[= ]+|-p\s+)\d+/, (_, flag) => flag + p.port);
  if (
    !/^(?:(?:npm|pnpm|yarn|bun) (?:run )?[\w:.-]+|(?:npx )?(?:next dev|vite|nuxt dev|ng serve|vue-cli-service serve))$/.test(
      cmd,
    )
  )
    return cmd;
  return cmd + (cmd.startsWith("npm ") ? " --" : "") + " --port " + p.port;
}
