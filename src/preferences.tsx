import { FolderOpen } from "lucide-react";
import type { Preferences as Prefs } from "../shared/types";
import { Info } from "./components/common";
import { Button } from "./components/ui/button";
import { call, run, useDeck } from "./store";
export function Preferences() {
  const prefs = useDeck((s) => s.data!.prefs);
  const save = (x: Partial<Prefs>) =>
    run(() => call("settings", x), "Settings saved");
  return (
    <>
      <h2 className="mb-3">Application</h2>
      <div className="panel px-5 py-2">
        <Info label="Fallback tools folder">
          <div className="flex gap-2 items-center">
            <code>{prefs.tools || "System paths only"}</code>
            {prefs.tools && (
              <Button variant="ghost" onClick={() => save({ tools: "" })}>
                Reset
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() =>
                run(async () => {
                  const tools = await call("folder", null);
                  if (tools) await call("settings", { tools });
                })
              }
            >
              <FolderOpen />
              Choose
            </Button>
          </div>
        </Info>
        <Info label="Default browser">
          <div className="flex gap-2 items-center">
            <span className="text-dim text-xs">
              {prefs.browser || "System default"}
            </span>
            {prefs.browser && (
              <Button variant="ghost" onClick={() => save({ browser: "" })}>
                Reset
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() =>
                run(async () => {
                  const browser = await call("browser", null);
                  if (browser) await save({ browser });
                })
              }
            >
              <FolderOpen />
              Choose
            </Button>
          </div>
        </Info>
        <Info label="Process refresh interval">
          <select
            value={prefs.interval}
            onChange={(e) => save({ interval: Number(e.target.value) })}
          >
            {[2, 4, 8, 15, 30, 60].map((v) => (
              <option key={v} value={v}>
                {v} seconds
              </option>
            ))}
          </select>
        </Info>
        <Info label="When closing LocalDeck">
          <select
            value={prefs.quit}
            onChange={(e) => save({ quit: e.target.value as Prefs["quit"] })}
          >
            <option value="stop">Stop managed projects</option>
            <option value="leave">Leave projects running</option>
          </select>
        </Info>
        <Info label="Project view">
          <select
            value={prefs.layout}
            onChange={(e) =>
              save({ layout: e.target.value as Prefs["layout"] })
            }
          >
            <option value="grid">Grid</option>
            <option value="list">List</option>
          </select>
        </Info>
      </div>
      <p className="mt-4 max-w-[620px]">
        Closing the window quits LocalDeck. Servers left running will appear as
        external processes next time. Live logs are available only during the
        managed session.
      </p>
      <p className="mt-6 text-xs">LocalDeck 0.1.1 · Local storage only</p>
    </>
  );
}
