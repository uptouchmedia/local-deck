import { contextBridge, ipcRenderer } from "electron";
import type { Bridge, LogEntry, Snapshot } from "../shared/types";
const bridge: Bridge = {
  call: (key, data) => ipcRenderer.invoke("deck:request", key, data),
  onChange(fn) {
    const handler = (_: unknown, patch: Partial<Snapshot>) => fn(patch);
    ipcRenderer.on("deck:change", handler);
    return () => {
      ipcRenderer.removeListener("deck:change", handler);
    };
  },
  onLogs(fn) {
    const handler = (_: unknown, id: string, entries: LogEntry[]) =>
      fn(id, entries);
    ipcRenderer.on("deck:logs", handler);
    return () => {
      ipcRenderer.removeListener("deck:logs", handler);
    };
  },
};
contextBridge.exposeInMainWorld("deck", bridge);
