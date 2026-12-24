import { isDeepStrictEqual } from "node:util";
import type { Snapshot } from "../shared/types";

// Send only the slices that changed. Poll timestamps alone shouldn't redraw the UI.
export function changes(
  before: Snapshot | undefined,
  now: Snapshot,
): Partial<Snapshot> | undefined {
  if (!before) return now;
  const patch: Partial<Snapshot> = {};
  if (!isDeepStrictEqual(before.projects, now.projects))
    patch.projects = now.projects;
  if (!isDeepStrictEqual(before.listeners, now.listeners))
    patch.listeners = now.listeners;
  if (!isDeepStrictEqual(before.prefs, now.prefs)) patch.prefs = now.prefs;
  if (before.problem !== now.problem) patch.problem = now.problem;
  if (!Object.keys(patch).length && !!before.scannedAt === !!now.scannedAt)
    return;
  return { ...patch, scannedAt: now.scannedAt };
}
