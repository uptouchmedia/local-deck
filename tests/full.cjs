const { execFileSync } = require("node:child_process");
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require("node:fs");
const { join } = require("node:path");
const root = mkdtempSync(join(require("node:os").tmpdir(), "localdeck-next-"));
function pnpm(args) {
  const desktop = args[0] === "test:desktop";
  const output = execFileSync("pnpm", args, {
    stdio: desktop ? ["ignore", "pipe", "inherit"] : "inherit",
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
      DECK_NEXT: require("node:fs").realpathSync(root),
    },
  });
  if (desktop) {
    const text = output.toString();
    process.stdout.write(text);
    if (!text.includes("Electron UI passed"))
      throw Error("Desktop tests did not finish successfully");
  }
}
try {
  mkdirSync(join(root, "pages"));
  writeFileSync(
    join(root, "pages/index.js"),
    "export default function Home(){return <h1>LocalDeck integration</h1>}",
  );
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "deck-integration",
      private: true,
      scripts: { dev: "next dev --webpack" },
      dependencies: { next: "16.5.3", react: "19.3.1", "react-dom": "19.3.1" },
    }),
  );
  pnpm(["--dir", root, "install", "--ignore-scripts", "--prefer-offline"]);
  pnpm(["test"]);
  pnpm(["test:desktop"]);
} finally {
  rmSync(root, { recursive: true, force: true });
}
