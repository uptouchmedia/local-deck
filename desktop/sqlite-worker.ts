// This module is shipped beside the app archive. It only accepts statements
// produced by the main-process Drizzle adapter, never renderer input.
import { parentPort, workerData } from "node:worker_threads";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
const { path, migrations } = workerData as {
  path: string;
  migrations: string[];
};
const db = new DatabaseSync(path);
db.exec("PRAGMA busy_timeout=2500; PRAGMA journal_mode=WAL;");
const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
if (version > migrations.length)
  throw Error("This database requires a newer LocalDeck version.");
for (const sql of migrations.slice(version)) db.exec(sql);
const channel = parentPort;
if (!channel) throw Error("Missing database channel.");
channel.on(
  "message",
  ({
    id,
    sql,
    params,
    method,
  }: {
    id: number;
    sql: string;
    params: SQLInputValue[];
    method: string;
  }) => {
    try {
      if (method === "close") {
        db.close();
        channel.postMessage({ id, rows: [] });
        channel.close();
        return;
      }
      const stmt = db.prepare(sql);
      if (method === "run") {
        stmt.run(...params);
        channel.postMessage({ id, rows: [] });
        return;
      }
      const rows = stmt.all(...params).map((row) => Object.values(row));
      channel.postMessage({ id, rows: method === "get" ? rows[0] : rows });
    } catch (error) {
      channel.postMessage({
        id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
);
