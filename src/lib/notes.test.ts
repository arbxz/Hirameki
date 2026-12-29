import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDemoDb } from "../demo/db";
import { validateManifest } from "./exportImport";
import { PRESETS } from "./themes";

// The style helpers are pure; the read/write tests run against the demo's
// in-memory SQLite, which is built by the app's real migrations.
vi.mock("./db", () => ({ getDb: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

const { getDb } = await import("./db");
const {
  NOTE_COLOR_KEYS,
  NOTE_FONT_SIZES,
  NOTE_HUES,
  contrast,
  createNote,
  inkOn,
  listNotes,
  noteHeaderStyle,
  noteStyle,
  noteTextStyle,
  parseNoteColor,
  stepFontSize,
  updateNote,
} = await import("./notes");

/** What color-mix(in srgb, a pct%, b) paints, for two opaque hexes. */
function mixHex(a: string, pct: number, b: string): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5]
    .map((i) => Math.round((at(a, i) * pct + at(b, i) * (100 - pct)) / 100))
    .map((c) => c.toString(16).padStart(2, "0"))
    .join("")}`;
}

describe("noteStyle", () => {
  it("is the theme's plain sheet when color is null", () => {
    // The accent carries the card's rule, not a wash over its face: text sits
    // on plain paper so it stays legible whatever the accent is set to.
    const s = noteStyle(null, false);
    expect(String(s.border)).toContain("var(--accent)");
    expect(s.background).toBe("var(--surface-solid)");
    expect(s.color).toBe("var(--text)");
    expect(s.backdropFilter).toBeUndefined();
  });

  it("builds a palette color out of the theme's surface and ink", () => {
    const s = noteStyle("yellow", false);
    expect(s.background).toContain(NOTE_HUES.yellow);
    expect(s.background).toContain("var(--surface-solid)");
    expect(s.color).toBe("var(--text)");
  });

  it("paints a custom color exactly as picked", () => {
    const s = noteStyle("#102030", false);
    expect(s.background).toBe("#102030");
    expect(s.color).toBe(inkOn("#102030"));
  });

  it("adds a blur backdrop for the glass variant", () => {
    for (const color of [null, "blue", "#102030"] as const) {
      expect(noteStyle(color, true).backdropFilter).toContain("blur");
    }
  });
});

describe("note legibility", () => {
  // Reads the percentage out of the real style, so retuning it is covered too.
  const paint = (css: unknown, surface: string) => {
    const m = /^color-mix\(in srgb, (#\w{6}) (\d+)%, var\(--surface-solid\)\)$/.exec(
      String(css),
    );
    if (!m) throw new Error(`unexpected note background: ${String(css)}`);
    return mixHex(m[1], Number(m[2]), surface);
  };

  it.each(Object.entries(PRESETS))(
    "keeps every palette color at 4.5:1 or better on %s",
    (_name, theme) => {
      for (const key of NOTE_COLOR_KEYS) {
        for (const css of [
          noteStyle(key, false).background,
          noteHeaderStyle(key, false).background,
        ]) {
          const bg = paint(css, theme.surfaceSolid);
          expect(contrast(theme.text, bg), `${key} ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );

  it("picks a readable ink for any custom color", () => {
    // Grays are the worst case: every luminance, including the midpoint where
    // neither ink has an advantage.
    for (let i = 0; i < 256; i++) {
      const c = `#${i.toString(16).padStart(2, "0").repeat(3)}`;
      expect(contrast(c, inkOn(c)), c).toBeGreaterThanOrEqual(4.5);
    }
    expect(inkOn("#ffffff")).not.toBe(inkOn("#000000"));
  });
});

describe("parseNoteColor", () => {
  it("keeps palette keys and custom colors", () => {
    expect(parseNoteColor("pink")).toBe("pink");
    expect(parseNoteColor("#A1b2C3")).toBe("#A1b2C3");
    expect(parseNoteColor(null)).toBeNull();
  });

  it("falls back to the plain sheet for anything else", () => {
    for (const raw of ["", "teal", "#fff", "toString", "red; x: url(y)"]) {
      expect(parseNoteColor(raw)).toBeNull();
    }
  });
});

describe("noteTextStyle", () => {
  it("applies the note's typeface, size and alignment", () => {
    expect(noteTextStyle({ font: "mono", align: "center", fontSize: 20 })).toMatchObject({
      fontFamily: "var(--mono)",
      textAlign: "center",
      fontSize: 20,
    });
  });
});

describe("saving notes", () => {
  const at = { x: 0, y: 0, width: 220, height: 200 };
  let db: Awaited<ReturnType<typeof openDemoDb>>;
  const saved = async (id: string) =>
    (await listNotes("ui-refs")).find((n) => n.id === id);

  beforeEach(async () => {
    db = await openDemoDb({});
    vi.mocked(getDb).mockResolvedValue(db as Awaited<ReturnType<typeof getDb>>);
  });

  it("round-trips a fully styled note", async () => {
    const note = await createNote("ui-refs", {
      ...at,
      color: "#102030",
      glass: true,
      font: "mono",
      align: "right",
    });
    expect(await saved(note.id)).toEqual(note);
  });

  it("saves a restyle", async () => {
    const { id } = await createNote("ui-refs", at);
    expect(await saved(id)).toMatchObject({ font: "sans", align: "left" });
    await updateNote(id, { color: "blue", font: "mono", align: "center" });
    expect(await saved(id)).toMatchObject({ color: "blue", font: "mono", align: "center" });
  });

  it("only uses columns that export and import know about", async () => {
    const notes = await db.select<Record<string, unknown>[]>("SELECT * FROM notes");
    expect(notes.length).toBeGreaterThan(0);
    expect(() => validateManifest({ notes })).not.toThrow();
  });
});

describe("stepFontSize", () => {
  const first = NOTE_FONT_SIZES[0];
  const last = NOTE_FONT_SIZES[NOTE_FONT_SIZES.length - 1];

  it("moves to the next/previous ladder size", () => {
    expect(stepFontSize(14, 1)).toBe(16);
    expect(stepFontSize(14, -1)).toBe(12);
  });

  it("clamps at both ends of the ladder", () => {
    expect(stepFontSize(first, -1)).toBe(first);
    expect(stepFontSize(last, 1)).toBe(last);
  });

  it("snaps a between-ladder value to a neighbour", () => {
    // 15 is closest to 14 (index 2) → up gives 16, down gives 12.
    expect(stepFontSize(15, 1)).toBe(16);
    expect(stepFontSize(15, -1)).toBe(12);
  });
});
