import { describe, expect, it } from "vitest";
import { demoAssetSrc } from "./assets";
import { openDemoDb } from "./db";
import { ITEMS } from "./seed";

// No config: in Node, sql.js finds its own wasm file.
const open = () => openDemoDb({});

describe("demo database", () => {
  it("runs the app's migrations and seeds a board", async () => {
    const db = await open();
    const boards = await db.select<{ name: string }[]>(
      "SELECT name FROM boards WHERE workspace_id = $1 ORDER BY position",
      ["ws-personal"],
    );
    expect(boards[0].name).toBe("Mascots");
    const items = await db.select<unknown[]>("SELECT * FROM items WHERE board_id = $1", ["mascots"]);
    expect(items).toHaveLength(ITEMS.length);
  });

  it("binds $n by number, whatever order the query uses them in", async () => {
    const db = await open();
    const res = await db.execute(
      "UPDATE boards SET name = $2 WHERE id = $1",
      ["mascots", "Renamed"],
    );
    expect(res.rowsAffected).toBe(1);
    await expect(
      db.select("SELECT name FROM boards WHERE id = $1", ["mascots"]),
    ).resolves.toEqual([{ name: "Renamed" }]);
  });

  it("has a file for every seeded image", () => {
    for (const [image] of ITEMS) {
      expect(demoAssetSrc(`images/${image}.webp`)).toBeTruthy();
    }
  });
});
