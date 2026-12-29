import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDemoDb } from "../demo/db";
import type { Manifest } from "./exportImport";

// Moving boards between versions, run against real SQLite built by the app's
// own migrations. Only the file dialog and the Rust side are faked.
vi.mock("./db", () => ({ getDb: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
  save: vi.fn(async () => "/out.json"),
}));

const { getDb } = await import("./db");
const { invoke } = await import("@tauri-apps/api/core");
const { applyBundle, exportBundle, unpackNoteExtras } = await import("./exportImport");
const { createNote, listNotes } = await import("./notes");

type Db = Awaited<ReturnType<typeof openDemoDb>>;
let db: Db;
const freshDb = async () => {
  db = await openDemoDb({});
  vi.mocked(getDb).mockResolvedValue(db as Awaited<ReturnType<typeof getDb>>);
};
beforeEach(freshDb);

/** What the last export handed to Rust. */
const exported = () =>
  JSON.parse(
    (vi.mocked(invoke).mock.lastCall![1] as { manifest: string }).manifest,
  ) as Manifest;

const WORKSPACE = { id: "ws-personal", name: "Studio" };
const styled = {
  x: 0, y: 0, width: 220, height: 200, text: "styled",
  color: "#102030", font: "mono", align: "center",
} as const;

// The notes columns every release from v0.4.0 to v0.6.1 accepts. Frozen: those
// versions are out there and won't learn new ones.
const RELEASED_NOTE_COLUMNS = [
  "board_id", "color", "created_at", "font_size", "glass", "height", "id",
  "text", "width", "x", "y", "z",
];

describe.each(["workspace", "all"] as const)("a %s export", (scope) => {
  it("only holds what released versions accept", async () => {
    await createNote("ui-refs", styled);
    await exportBundle(scope, WORKSPACE);
    for (const row of exported().notes) {
      expect(Object.keys(row).sort()).toEqual(RELEASED_NOTE_COLUMNS);
      expect(String(row.color)).not.toMatch(/^#/); // they crash on these
    }
  });

  it("comes back into this version with nothing lost", async () => {
    await createNote("ui-refs", styled);
    await exportBundle(scope, WORKSPACE);
    const manifest = exported();
    await freshDb();
    await applyBundle({ manifest, scope, legacy: false });
    const [{ board_id }] = await db.select<{ board_id: string }[]>(
      "SELECT board_id FROM notes WHERE text = 'styled'",
    );
    expect(await listNotes(board_id)).toMatchObject([styled]);
    expect(await db.select("SELECT * FROM settings WHERE key = 'notes.extras'")).toEqual([]);
  });

  it("from an older version still imports", async () => {
    await exportBundle(scope, WORKSPACE);
    const manifest = exported(); // unstyled notes: exactly the old shape
    expect(manifest.settings.some((r) => r.key === "notes.extras")).toBe(false);
    await freshDb();
    await applyBundle({ manifest, scope, legacy: false });
    const rows = await db.select<{ font: string; align: string }[]>(
      "SELECT font, align FROM notes",
    );
    expect(rows.length).toBeGreaterThanOrEqual(manifest.notes.length);
    for (const r of rows) expect(r).toEqual({ font: "sans", align: "left" });
  });
});

describe("unpackNoteExtras", () => {
  const bundle = (value: string, color: string | null = null) => ({
    notes: [{ id: "n1", text: "hi", color }],
    settings: [{ workspace_id: null, key: "notes.extras", value }],
  });

  it("keeps the notes when the styles are unreadable", () => {
    for (const bad of ["{nope", "null", '{"n1":null}', '{"n1":3}']) {
      expect(unpackNoteExtras(bundle(bad)).notes).toEqual(bundle(bad).notes);
    }
  });

  it("ignores columns it doesn't know", () => {
    const out = unpackNoteExtras(bundle('{"n1":{"font":"mono","x) --":"1"}}'));
    expect(out.notes).toEqual([{ id: "n1", text: "hi", color: null, font: "mono" }]);
  });

  it("lets a color picked since in an older version win", () => {
    const out = unpackNoteExtras(bundle('{"n1":{"color":"#102030"}}', "blue"));
    expect(out.notes[0].color).toBe("blue");
  });
});

describe("upgrading a database from v0.6.1", () => {
  it("keeps every note as it was", async () => {
    const migrations = Object.entries(
      import.meta.glob<string>("../../src-tauri/migrations/*.sql", {
        eager: true,
        query: "?raw",
        import: "default",
      }),
    ).sort(([a], [b]) => a.localeCompare(b));
    const isNew = ([path]: [string, string]) => path.split("/").pop()! >= "008";
    const run = (list: [string, string][]) => list.forEach(([, sql]) => old.exec(sql));
    const SQL = await initSqlJs();
    const old = new SQL.Database();
    run(migrations.filter((m) => !isNew(m)));
    old.exec(`INSERT INTO boards (id, workspace_id, name, created_at, updated_at)
                VALUES ('b1', 'ws-personal', 'Old', 1, 1);
              INSERT INTO notes (id, board_id, text, x, y, width, height, z, color, glass, font_size, created_at)
                VALUES ('n1', 'b1', 'keep me', 1, 2, 220, 200, 3, 'yellow', 1, 20, 4);`);
    const read = () => {
      const [r] = old.exec("SELECT * FROM notes");
      return Object.fromEntries(r.columns.map((c, i) => [c, r.values[0][i]]));
    };
    const before = read();
    run(migrations.filter(isNew));
    expect(read()).toEqual({ ...before, font: "sans", align: "left" });
  });
});
