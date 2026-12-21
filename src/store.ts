import { create } from "zustand";
import type { Bridge, Snapshot } from "../shared/types";
declare global {
  interface Window {
    deck: Bridge;
  }
}
export const call = window.deck.call;
export type Page =
  "Overview" | "Projects" | "Running Processes" | "Ports" | "Settings";
export type Tab = "Overview" | "Logs" | "Processes" | "Settings";
type State = {
  data?: Snapshot;
  page: Page;
  detail?: string;
  tab: Tab;
  search: string;
  filter: string;
  form?: string;
  selected?: string;
  toast?: string;
  failure?: string;
};
export const useDeck = create<State>(() => ({
  page: "Overview",
  tab: "Overview",
  search: "",
  filter: "All",
}));
export const set = useDeck.setState;
let timeout: number;
export function notify(toast: string) {
  set({ toast });
  clearTimeout(timeout);
  timeout = window.setTimeout(() => set({ toast: undefined }), 4600);
}
export function errorText(e: unknown) {
  return String(e)
    .replace(/^.*?Error invoking remote method .*?: Error: /, "")
    .replace(/^Error: /, "");
}
export async function run(fn: () => Promise<unknown>, message?: string) {
  try {
    await fn();
    if (message) notify(message);
  } catch (e) {
    notify(errorText(e));
  }
}
export function go(page: Page, detail?: string, tab: Tab = "Overview") {
  set({
    page,
    detail,
    tab,
    search: "",
    filter: "All",
    selected: undefined,
    form: undefined,
  });
  if (detail) void run(() => call("settings", { recent: detail }));
}
export async function update() {
  try {
    set({ data: await call("snapshot", null), failure: undefined });
  } catch (e) {
    set({ failure: errorText(e) });
  }
}
