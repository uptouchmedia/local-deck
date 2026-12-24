import type { LogEntry } from "./types";
export function mergeLogs(history: LogEntry[], pending: LogEntry[]) {
  const bySequence = new Map<number, LogEntry>();
  for (const line of [...history, ...pending]) bySequence.set(line.seq, line);
  return [...bySequence.values()].sort((a, b) => a.seq - b.seq);
}
