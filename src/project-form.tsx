import { FolderOpen, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { adapters, usesPortFlag } from "../shared/frameworks";
import type { Item, Manager, PortResult, ProjectConfig } from "../shared/types";
import { localUrl } from "../shared/url";
import { Modal } from "./components/common";
import { Button } from "./components/ui/button";
import { call, errorText, go, notify, run, set, useDeck } from "./store";
const frameworks = adapters.map((a) => a.name);
const blank: ProjectConfig = {
  name: "",
  directory: "",
  framework: "Node.js",
  manager: "npm",
  command: "",
  port: 3000,
  url: "http://localhost:3000",
  autoOpen: false,
  envNames: [],
};
export function ProjectForm({
  initial,
  onClose,
  project,
}: {
  initial: string;
  onClose: () => void;
  project?: Item;
}) {
  const [cfg, replace] = useState<ProjectConfig>(() => {
    if (!project) return blank;
    const { id, runtime, ...config } = project;
    return config;
  });
  const [scripts, list] = useState<string[]>([]),
    [error, fail] = useState(""),
    [working, busy] = useState(false),
    [port, check] = useState<PortResult>();
  function patch(fields: Partial<ProjectConfig>) {
    replace((p) => ({ ...p, ...fields }));
  }
  async function browse(path?: string) {
    busy(true);
    fail("");
    try {
      const row = path
        ? useDeck.getState().data?.listeners.find((l) => l.key === path)
        : undefined;
      path = row?.cwd || path || (await call("folder", null)) || "";
      if (!path) return;
      const d = await call("detect", path);
      list(d.scripts);
      replace(
        row
          ? {
              ...d.config,
              port: row.port,
              url: localUrl(d.config.url, row.port),
            }
          : d.config,
      );
      fail(d.warning || "");
    } catch (e) {
      fail(errorText(e));
    } finally {
      busy(false);
    }
  }
  useEffect(() => {
    if (!project) void browse(initial);
    else
      void call("detect", project.directory)
        .then((d) => list(d.scripts))
        .catch((e) => fail(errorText(e)));
  }, []);
  useEffect(() => {
    let current = true;
    check(undefined);
    if (cfg.port < 1 || cfg.port > 65535) return;
    const t = setTimeout(() => {
      call("port", { port: cfg.port, id: project?.id })
        .then((x) => {
          if (current) check(x);
        })
        .catch((e) => fail(errorText(e)));
    }, 350);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [cfg.port]);
  function changePort(value: number) {
    let url = cfg.url;
    try {
      if (value > 0 && value <= 65535)
        url = localUrl(url, value).replace(/\/$/, "");
    } catch {
      /* Keep an incomplete URL editable until save validates it. */
    }
    patch({ port: value, url });
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    busy(true);
    fail("");
    const restart =
      (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
      "restart";
    try {
      const id = await call("save", { id: project?.id, config: cfg, restart });
      if (id) {
        notify(restart ? "Restarting project…" : "Project saved");
        onClose();
        if (!project) set({ filter: "All", search: "" });
      }
    } catch (e) {
      fail(errorText(e));
    } finally {
      busy(false);
    }
  }
  const form = (
    <form onSubmit={save} className="grid grid-cols-2 gap-4">
      <label className="formlabel col-span-2">
        Project directory
        <div className="flex gap-2">
          <input
            required
            className="field mono"
            placeholder="/path/to/project"
            value={cfg.directory}
            onChange={(e) => patch({ directory: e.target.value })}
          />
          <Button
            type="button"
            disabled={working}
            variant="outline"
            onClick={() => browse()}
          >
            <FolderOpen />
            Browse
          </Button>
        </div>
      </label>
      <label className="formlabel">
        Project name
        <input
          required
          className="field"
          value={cfg.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
      </label>
      <label className="formlabel">
        Framework
        <input
          list="frameworks"
          className="field"
          required
          value={cfg.framework}
          onChange={(e) => patch({ framework: e.target.value })}
        />
        <datalist id="frameworks">
          {frameworks.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </datalist>
      </label>
      <label className="formlabel">
        Package manager
        <select
          value={cfg.manager}
          onChange={(e) => {
            const manager = e.target.value as Manager;
            patch({
              manager,
              command: cfg.command.replace(/^(npm|pnpm|yarn|bun)\b/, manager),
            });
          }}
        >
          {["npm", "pnpm", "yarn", "bun"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label className="formlabel">
        Package script
        <select
          value=""
          disabled={!scripts.length}
          onChange={(e) =>
            patch({ command: cfg.manager + " run " + e.target.value })
          }
        >
          <option value="" disabled>
            {scripts.length ? "Select a script" : "No scripts detected"}
          </option>
          {scripts.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="formlabel col-span-2">
        Startup command
        <input
          required
          className="field mono"
          placeholder="npm run dev"
          value={cfg.command}
          onChange={(e) => patch({ command: e.target.value })}
        />
        <p className="text-xs">
          Use <code>{"{port}"}</code> for a custom port flag.{" "}
          {usesPortFlag(cfg.framework)
            ? "Standard dev commands receive --port automatically."
            : "Only PORT is set automatically. Your server must read it or use a custom flag."}
        </p>
      </label>
      <label className="formlabel">
        Configured port
        <input
          type="number"
          className="field mono"
          required
          min="1"
          max="65535"
          value={cfg.port || ""}
          onChange={(e) => changePort(Number(e.target.value))}
        />
      </label>
      <label className="formlabel">
        Local URL
        <input
          className="field mono"
          type="url"
          required
          value={cfg.url}
          onChange={(e) => patch({ url: e.target.value })}
        />
      </label>
      {port && !port.available && (
        <div className="warn col-span-2 row">
          Port {cfg.port} · {port.owner}
          {port.alternative && (
            <Button
              size="sm"
              type="button"
              variant="outline"
              onClick={() => changePort(port.alternative!)}
            >
              Use {port.alternative}
            </Button>
          )}
        </div>
      )}
      <label className="flex items-center gap-2 text-[13px] col-span-2">
        <input
          type="checkbox"
          checked={cfg.autoOpen}
          onChange={(e) => patch({ autoOpen: e.target.checked })}
        />
        Open browser when ready
      </label>
      <details className="col-span-2 text-xs text-dim">
        <summary className="cursor-pointer">
          Additional environment variables ({cfg.envNames.length})
        </summary>
        <label className="formlabel mt-3">
          Names to inherit from LocalDeck, separated by commas
          <input
            className="field mono"
            key={cfg.directory}
            defaultValue={cfg.envNames.join(", ")}
            placeholder="APP_MODE, FEATURE_FLAG"
            onChange={(e) =>
              patch({
                envNames: [
                  ...new Set(
                    e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  ),
                ],
              })
            }
          />
          Enter names only. Values stay out of the database and are passed to
          the running project.
        </label>
      </details>
      {error && <div className="warn col-span-2">{error}</div>}
      <div className="row col-span-2 pt-4 border-t border-line">
        {project ? (
          <Button
            type="button"
            variant="destructive"
            disabled={!!project.runtime.pid && !project.runtime.external}
            onClick={() =>
              run(async () => {
                if (await call("remove", project.id)) go("Projects");
              })
            }
          >
            <Trash2 />
            Remove
          </Button>
        ) : (
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={working}>
            {working ? "Working…" : project ? "Save changes" : "Save project"}
          </Button>
          {project?.runtime.pid && !project.runtime.external && (
            <Button
              type="submit"
              variant="outline"
              value="restart"
              disabled={working}
            >
              Save & restart
            </Button>
          )}
        </div>
      </div>
    </form>
  );
  return project ? (
    <div className="panel p-6 max-w-[750px]">{form}</div>
  ) : (
    <Modal title="Add project" close={onClose}>
      {form}
    </Modal>
  );
}
