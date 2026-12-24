// Avoid echoing inline credentials in read-only summaries. The editable command
// and native permission sheet intentionally show exactly what will execute.
export function commandSummary(command: string) {
  const standard =
    /^(?:(?:npm|pnpm|yarn|bun) (?:run )?[\w:.-]+|node [\w./-]+|(?:npx )?(?:next dev|vite|nuxt dev|ng serve|vue-cli-service serve))(?: (?:-- )?(?:--port[= ]|-p )\d+)?$/;
  return standard.test(command)
    ? command
    : "Custom command · review in Settings";
}
export const variableName = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
export function allowedVariable(name: string) {
  return (
    variableName.test(name) &&
    !/^(?:ELECTRON_|NODE_|DYLD_|LD_|BASH_|npm_|PNPM_|__|PATH$|PORT$|ENV$|SHELL$|HOME$|PWD$|IFS$)/i.test(
      name,
    )
  );
}
