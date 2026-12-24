import { Worker } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { eq } from "drizzle-orm";
import type { Project, Manager } from "../../shared/types";
const projects = sqliteTable("projects", {
  id: text().primaryKey(),
  name: text().notNull(),
  directory: text().unique().notNull(),
  framework: text().notNull(),
  manager: text().$type<Manager>().notNull(),
  command: text().notNull(),
  port: integer().notNull(),
  url: text().notNull(),
  envNames: text("env_names", { mode: "json" }).$type<string[]>().notNull(),
  autoOpen: integer("auto_open", { mode: "boolean" }).notNull(),
});
const preferences = sqliteTable("preferences", {
  key: text().primaryKey(),
  value: text().notNull(),
});
export class Database {
  private worker: Worker;
  private orm;
  private next = 0;
  private failure?: Error;
  private pending = new Map<
    number,
    { resolve: (rows: unknown[]) => void; reject: (e: Error) => void }
  >();
  constructor(
    path: string,
    root: string,
    workerFile = join(root, "out/desktop/sqlite-worker.js"),
  ) {
    const migrations = ["001.sql", "002.sql"].map((file) =>
      readFileSync(join(root, "migrations", file), "utf8"),
    );
    this.worker = new Worker(workerFile, { workerData: { path, migrations } });
    this.worker.on(
      "message",
      ({
        id,
        rows,
        error,
      }: {
        id: number;
        rows: unknown[];
        error?: string;
      }) => {
        const request = this.pending.get(id);
        this.pending.delete(id);
        if (error) request?.reject(new Error(error));
        else request?.resolve(rows);
      },
    );
    this.worker.on("error", (error) =>
      this.fail(error instanceof Error ? error : new Error(String(error))),
    );
    this.worker.on("exit", () => this.fail(new Error("Database closed.")));
    this.orm = drizzle(async (sql, params, method) => ({
      rows: await this.query(sql, params, method),
    }));
  }
  private fail(error: Error) {
    this.failure ??= error;
    for (const request of this.pending.values()) request.reject(error);
    this.pending.clear();
  }
  private query(sql: string, params: unknown[], method: string) {
    return new Promise<unknown[]>((resolve, reject) => {
      if (this.failure) return reject(this.failure);
      const id = ++this.next;
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, sql, params, method });
    });
  }
  list() {
    return this.orm.select().from(projects).all();
  }
  async save(project: Project) {
    await this.orm
      .insert(projects)
      .values(project)
      .onConflictDoUpdate({ target: projects.id, set: project });
  }
  async remove(id: string) {
    await this.orm.delete(projects).where(eq(projects.id, id));
  }
  prefs() {
    return this.orm.select().from(preferences).all();
  }
  async set(key: string, value: string) {
    await this.orm
      .insert(preferences)
      .values({ key, value })
      .onConflictDoUpdate({ target: preferences.key, set: { value } });
  }
  close() {
    return this.query("", [], "close");
  }
}
