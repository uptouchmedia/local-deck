import { contextBridge, ipcRenderer } from "electron";
import type { Bridge, LogEntry } from "../shared/types";
const bridge: Bridge = {
  call: (key, data) => ipcRenderer.invoke("deck:request", key, data),
  onChange(fn) {
    const handler = () => fn();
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
