import type Database from "@tauri-apps/plugin-sql";
import initSqlJs, { type SqlJsConfig, type SqlValue } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { seed } from "./seed";

// The demo's database: real SQLite (sql.js) in memory, built by the app's own
// migrations, so a schema change reaches the demo without a second copy of it
// here. A reload starts over, which is what keeps screenshots repeatable.

const migrations = import.meta.glob<string>("../../src-tauri/migrations/*.sql", {
  eager: true,
  query: "?raw",
  import: "default",
});

/** plugin-sql binds $1, $2… by number; sql.js wants them by name. */
const bind = (values: unknown[] = []) =>
  Object.fromEntries(values.map((v, i) => [`$${i + 1}`, v as SqlValue]));

export async function openDemoDb(
  config: SqlJsConfig = { locateFile: () => wasmUrl },
): Promise<Pick<Database, "select" | "execute">> {
  const SQL = await initSqlJs(config);
  const db = new SQL.Database();
  for (const path of Object.keys(migrations).sort()) db.exec(migrations[path]);

  const execute = async (sql: string, values?: unknown[]) => {
    db.run(sql, bind(values));
    return { rowsAffected: db.getRowsModified() };
  };
  const select = async <T>(sql: string, values?: unknown[]): Promise<T> => {
    const stmt = db.prepare(sql, bind(values));
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows as T;
  };

  await seed(execute);
  return { select, execute };
}
