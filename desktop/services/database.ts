import { DatabaseSync } from "node:sqlite";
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
  autoOpen: integer("auto_open", { mode: "boolean" }).notNull(),
});
const preferences = sqliteTable("preferences", {
  key: text().primaryKey(),
  value: text().notNull(),
});
export class Database {
  private sqlite: DatabaseSync;
  private orm;
  constructor(path: string, root: string) {
    this.sqlite = new DatabaseSync(path);
    this.sqlite.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=2500;");
    if (this.sqlite.prepare("PRAGMA user_version").get()?.user_version === 0)
      this.sqlite.exec(readFileSync(join(root, "migrations/001.sql"), "utf8"));
    this.orm = drizzle(async (sql, params, method) => {
      const stmt = this.sqlite.prepare(sql);
      if (method === "run") {
        stmt.run(...params);
        return { rows: [] };
      }
      const rows = stmt.all(...params).map((row) => Object.values(row));
      return { rows: method === "get" ? rows[0] : rows };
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
    this.sqlite.close();
  }
}
