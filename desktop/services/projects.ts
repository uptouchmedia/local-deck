import { allowedVariable } from "../../shared/privacy";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Project, ProjectConfig } from "../../shared/types";
import { localUrl } from "../../shared/url";
import { directory } from "./detection";
import type { Database } from "./database";
export const portSchema = z.int().min(1).max(65535);
export const pathSchema = z
  .string()
  .min(1)
  .max(4096)
  .regex(/^\/[^\0\r\n]*$/);
const line = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .regex(/^[^\0\r\n]+$/);
export const configSchema = z.strictObject({
  name: line,
  directory: pathSchema,
  framework: line,
  manager: z.enum(["npm", "pnpm", "yarn", "bun"]),
  port: portSchema,
  command: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .regex(/^[^\0\r\n]+$/),
  url: z.string().max(4096),
  autoOpen: z.boolean(),
  envNames: z
    .array(
      z.string().refine(allowedVariable, "Invalid or reserved variable name"),
    )
    .max(50),
});
export class Projects {
  all: Project[] = [];
  private index = new Map<string, Project>();
  constructor(private db: Database) {}
  async load() {
    this.all = await this.db.list();
    this.index = new Map(this.all.map((p) => [p.id, p]));
  }
  get(id: string) {
    const p = this.index.get(id);
    if (!p) throw Error("Project no longer exists.");
    return p;
  }
  async prepare(config: ProjectConfig, id?: string) {
    const p = configSchema.parse(config);
    if (id) this.get(id);
    p.directory = await directory(p.directory);
    p.url = localUrl(p.url, p.port);
    if (this.all.some((x) => x.id !== id && x.directory === p.directory))
      throw Error("This directory is already registered.");
    return { ...p, id: id || randomUUID() };
  }
  async save(p: Project) {
    await this.db.save(p);
    await this.load();
  }
  async remove(id: string) {
    this.get(id);
    await this.db.remove(id);
    await this.load();
  }
}
