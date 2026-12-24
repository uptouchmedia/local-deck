import { useSyncExternalStore, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { MoreHorizontal, X, Copy, ExternalLink } from "lucide-react";
import {
  siNextdotjs,
  siVite,
  siNodedotjs,
  siVuedotjs,
  siNuxt,
  siNestjs,
  siAngular,
  siReact,
  siExpress,
} from "simple-icons";
import { Button } from "./ui/button";
import { call, run } from "../store";
import type { Item, Listener } from "../../shared/types";
import { localUrl } from "../../shared/url";
export function Framework({ name }: { name: string }) {
  const icon =
    (
      {
        "Next.js": siNextdotjs,
        "React + Vite": siReact,
        Vite: siVite,
        Vue: siVuedotjs,
        Angular: siAngular,
        Nuxt: siNuxt,
        NestJS: siNestjs,
        Express: siExpress,
      } as Record<string, typeof siReact>
    )[name] || siNodedotjs;
  return (
    <div
      className="grid place-items-center size-9 shrink-0 rounded-lg border border-line bg-[#101216]"
      title={name}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill={
          ["000000", "111111"].includes(icon.hex) ? "white" : "#" + icon.hex
        }
      >
        <path d={icon.path} />
      </svg>
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/65 z-40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed z-50 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 panel p-6 w-[570px] max-h-[93vh] overflow-y-auto shadow-2xl"
        >
          <div className="row mb-5">
            <Dialog.Title className="text-xl font-semibold">
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button title="Close" size="icon" variant="ghost">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export type Choice = [string, ReactNode, () => void];
export function Menu({ items }: { items: Choice[] }) {
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button size="icon" variant="ghost" title="More actions">
          <MoreHorizontal />
        </Button>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="menu" align="end" sideOffset={4}>
          {items.map(([label, icon, fn]) => (
            <Dropdown.Item
              key={label}
              onSelect={fn}
              className={/Kill|Remove|Stop/.test(label) ? "text-red-300" : ""}
            >
              {icon}
              {label}
            </Dropdown.Item>
          ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
let now = Date.now();
let clock: number | undefined;
const subscribers = new Set<() => void>();
function subscribe(fn: () => void) {
  subscribers.add(fn);
  if (!clock) {
    now = Date.now();
    clock = window.setInterval(() => {
      now = Date.now();
      for (const notify of subscribers) notify();
    }, 1000);
  }
  return () => {
    subscribers.delete(fn);
    if (!subscribers.size) {
      clearInterval(clock);
      clock = undefined;
    }
  };
}
function getTime() {
  return now;
}
function idle() {
  return () => {};
}
export function Time({ since }: { since?: number }) {
  const current = useSyncExternalStore(since ? subscribe : idle, getTime);
  if (!since) return <>—</>;
  const sec = Math.max(0, Math.floor((current - since) / 1000)),
    min = Math.floor(sec / 60),
    h = Math.floor(min / 60);
  return (
    <>
      {h >= 24
        ? Math.floor(h / 24) + "d " + (h % 24) + "h"
        : h
          ? h + "h " + (min % 60) + "m"
          : min
            ? min + "m " + (sec % 60) + "s"
            : sec + "s"}
    </>
  );
}
export function address(p: Item) {
  return localUrl(p.url, p.runtime.actual || p.port).replace(/\/$/, "");
}
export function rowUrl(row: Listener, project?: Item) {
  return localUrl(project?.url || "http://localhost", row.port);
}
export function copy(text: string) {
  return run(() => navigator.clipboard.writeText(text), "Copied to clipboard");
}
export function Web({
  id,
  identity,
  url,
}: {
  id?: string;
  identity?: string;
  url: string;
}) {
  return (
    <div className="flex items-center">
      <Button
        size="icon"
        variant="ghost"
        title="Copy URL"
        onClick={() => copy(url)}
      >
        <Copy />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        title={"Open " + url}
        onClick={() => run(() => call("open", { id, key: identity }))}
      >
        <ExternalLink />
      </Button>
    </div>
  );
}
export function Info({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="row py-3.5 text-[13px] gap-6 border-b border-line last:border-0">
      <span className="text-dim shrink-0">{label}</span>
      <div className="break-all text-right min-w-0">{children}</div>
    </div>
  );
}
