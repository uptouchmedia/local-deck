import type { LogEntry } from "../../shared/types";
export class Logs {
  private buffers = new Map<
    string,
    { entries: LogEntry[]; size: number; sent: number }
  >();
  private seq = 0;
  private timer?: NodeJS.Timeout;
  constructor(private emit: (id: string, entries: LogEntry[]) => void) {}
  read(id: string) {
    return this.buffers.get(id)?.entries || [];
  }
  clear(id: string) {
    this.buffers.delete(id);
    this.emit(id, []);
  }
  add(id: string, text: string, stream: LogEntry["stream"] = "system") {
    let b = this.buffers.get(id);
    if (!b) {
      b = { entries: [], size: 0, sent: 0 };
      this.buffers.set(id, b);
    }
    text = text.slice(-65536);
    b.entries.push({ seq: ++this.seq, at: Date.now(), text, stream });
    b.size += text.length;
    while (b.size > 512 * 1024 || b.entries.length > 2000)
      b.size -= b.entries.shift()!.text.length;
    if (!this.timer)
      this.timer = setTimeout(() => {
        this.timer = undefined;
        for (const [key, buf] of this.buffers) {
          const entries = buf.entries.filter((e) => e.seq > buf.sent);
          if (entries.length) {
            buf.sent = entries[entries.length - 1].seq;
            this.emit(key, entries);
          }
        }
      }, 100);
  }
  close() {
    clearTimeout(this.timer);
    this.buffers.clear();
  }
}
