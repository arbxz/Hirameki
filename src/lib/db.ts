import Database from "@tauri-apps/plugin-sql";
import { isDemo } from "./demo";

// Single shared connection. Migrations run automatically on load (registered in
// src-tauri/src/lib.rs).
type Db = Pick<Database, "select" | "execute">;
let dbPromise: Promise<Db> | null = null;

const load = (): Promise<Db> =>
  import.meta.env.DEV && isDemo
    ? import("../demo/db").then((m) => m.openDemoDb())
    : Database.load("sqlite:inspo.db");

export function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = load().catch((e) => {
      // Never cache a failed load. The file can be briefly unavailable — a
      // second copy of the app starting, or an import that has just finished
      // writing — and caching that rejection poisons every query for the life
      // of the window: the board list comes back empty, the canvas says "this
      // board is empty", and only a restart clears it. Dropping the cache lets
      // the next call try again.
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

/** Drop the cached connection (tests; recovering from a failed load). */
export function resetDb(): void {
  dbPromise = null;
}
