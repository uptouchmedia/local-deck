// Local ad-hoc signature for Apple Silicon. Distribution requires a Developer ID.
const { execFileSync } = require("node:child_process");
const bundle =
  "release/" +
  require("../package.json").version +
  "/" +
  (process.arch === "arm64" ? "mac-arm64" : "mac") +
  "/LocalDeck.app";
for (const args of [
  ["--force", "--deep", "--sign", "-"],
  ["--verify", "--deep", "--strict"],
]) {
  execFileSync("/usr/bin/codesign", [...args, bundle], { stdio: "inherit" });
}
