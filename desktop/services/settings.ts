import { z } from "zod";
import type { Preferences } from "../../shared/types";
import type { Database } from "./database";
export const prefsSchema = z.strictObject({
  layout: z.enum(["grid", "list"]),
  recent: z.string().max(64),
  interval: z.int().min(2).max(60),
  browser: z.union([
    z.literal(""),
    z.string().startsWith("/").endsWith(".app").max(4096),
  ]),
  tools: z
    .string()
    .max(4096)
    .regex(/^(?:\/[^:\0\r\n]*)?$/),
  quit: z.enum(["leave", "stop"]),
});
export class Settings {
  value: Preferences = {
    layout: "grid",
    recent: "",
    interval: 4,
    browser: "",
    tools: "",
    quit: "stop",
  };
  constructor(private db: Database) {}
  async load() {
    for (const { key, value } of await this.db.prefs()) {
      try {
        Object.assign(
          this.value,
          prefsSchema.partial().parse({ [key]: JSON.parse(value) }),
        );
      } catch {
        /* Keep defaults for incompatible preferences. */
      }
    }
  }
  async update(input: Partial<Preferences>) {
    const changes = prefsSchema.partial().parse(input);
    for (const [key, value] of Object.entries(changes))
      await this.db.set(key, JSON.stringify(value));
    Object.assign(this.value, changes);
  }
}
