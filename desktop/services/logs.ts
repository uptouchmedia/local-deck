import type { LogEntry } from "../../shared/types";
type BufferState = { entries: LogEntry[]; size: number };
export class Logs {
  private buffers = new Map<string, BufferState>();
  private seq = 0;
  private timer?: NodeJS.Timeout;
  private viewer: string | null = null;
  private sent = 0;
  constructor(private emit: (id: string, entries: LogEntry[]) => void) {}
  read(id: string) {
    return this.buffers.get(id)?.entries ?? [];
  }
  watch(id: string | null) {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.viewer = id;
    this.sent = this.seq;
    return id ? this.read(id) : [];
  }
  clear(id: string) {
    this.buffers.delete(id);
    if (this.viewer === id) this.emit(id, []);
  }
  add(id: string, text: string, stream: LogEntry["stream"] = "system") {
    let b = this.buffers.get(id);
    if (!b) {
      b = { entries: [], size: 0 };
      this.buffers.set(id, b);
    }
    text = text.slice(-65536);
    b.entries.push({ seq: ++this.seq, at: Date.now(), text, stream });
    b.size += text.length;
    while (b.size > 512 * 1024 || b.entries.length > 2000)
      b.size -= b.entries.shift()!.text.length;
    if (id !== this.viewer || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const entries = this.read(id);
      let start = entries.length;
      while (start > 0 && entries[start - 1].seq > this.sent) start--;
      if (start === entries.length) return;
      this.sent = entries[entries.length - 1].seq;
      this.emit(id, entries.slice(start));
    }, 100);
  }
  close() {
    this.watch(null);
    this.buffers.clear();
  }
}
