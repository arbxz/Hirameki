import type { CSSProperties } from "react";
import { v4 as uuid } from "uuid";
import { getDb } from "./db";

// Data-access + presentation for canvas sticky notes. Kept separate from repo.ts
// (board items) since notes are an independent concern: free-form text cards with
// their own geometry and style (color, glass, typeface, alignment). DB columns are
// snake_case; the app-facing Note type is camelCase (this file owns the mapping).

export interface Note {
  id: string;
  boardId: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  /** Palette key, a custom "#rrggbb", or null for the theme's plain sheet. */
  color: NoteColor | null;
  /** Frosted-glass background instead of solid. */
  glass: boolean;
  /** Base text size in world-space px (the UI floors it for readability at low zoom). */
  fontSize: number;
  font: NoteFont;
  align: NoteAlign;
  createdAt: number;
}

export type NoteFont = "sans" | "mono";
export type NoteAlign = "left" | "center" | "right";

/** The part of a note the style controls change. */
export type NoteStylePatch = Partial<
  Pick<Note, "color" | "glass" | "fontSize" | "font" | "align">
>;

interface NoteRow {
  id: string;
  board_id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  color: string | null;
  glass: number;
  font_size: number;
  font: string;
  align: string;
  created_at: number;
}

// ---------- palette + styling ----------

export type NoteColorKey =
  | "yellow"
  | "green"
  | "pink"
  | "purple"
  | "blue"
  | "gray";

export type CustomNoteColor = `#${string}`;
export type NoteColor = NoteColorKey | CustomNoteColor;

// One mid-tone hue per key, never painted as is: a note mixes it into the active
// theme's own surface (see noteTones), so "yellow" is a warm card on Dark and
// tinted paper on Drafting, and the theme's ink stays legible on both. The keys
// are what's stored, so these can be retuned without touching a saved note.
export const NOTE_HUES: Record<NoteColorKey, string> = {
  yellow: "#d9a514",
  green: "#3fa35b",
  pink: "#e0607e",
  purple: "#8f6fe0",
  blue: "#3b8fd9",
  gray: "#8a8a85",
};

export const NOTE_COLOR_KEYS = Object.keys(NOTE_HUES) as NoteColorKey[];

/** True for a "#rrggbb" the user picked, as opposed to a palette key. */
export function isCustomColor(
  color: NoteColor | null,
): color is CustomNoteColor {
  return color !== null && /^#[0-9a-f]{6}$/i.test(color);
}

/** A stored color we don't recognise falls back to the theme's plain sheet. */
export function parseNoteColor(raw: string | null): NoteColor | null {
  if (raw === null) return null;
  if ((NOTE_COLOR_KEYS as string[]).includes(raw)) return raw as NoteColorKey;
  return isCustomColor(raw as NoteColor) ? (raw as CustomNoteColor) : null;
}

// Pure black and white: anything softer leaves mid-tones where neither reaches 4.5:1.
const INK_DARK = "#000000";
const INK_LIGHT = "#ffffff";

/** WCAG relative luminance of a "#rrggbb". */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Whichever ink reads better on a custom color. */
export function inkOn(hex: string): string {
  return contrast(hex, INK_DARK) >= contrast(hex, INK_LIGHT)
    ? INK_DARK
    : INK_LIGHT;
}

// Default note text size, and the ladder the A-/A+ stepper walks (world px).
export const DEFAULT_NOTE_FONT_SIZE = 14;
export const NOTE_FONT_SIZES = [
  10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64,
] as const;

/**
 * Step a font size along NOTE_FONT_SIZES: `dir > 0` picks the next larger size,
 * `dir < 0` the next smaller, snapping a between-ladder value to its neighbour.
 * Clamped at both ends.
 */
export function stepFontSize(current: number, dir: 1 | -1): number {
  // Index of the ladder entry closest to the current size.
  let closest = 0;
  for (let i = 1; i < NOTE_FONT_SIZES.length; i++) {
    if (
      Math.abs(NOTE_FONT_SIZES[i] - current) <
      Math.abs(NOTE_FONT_SIZES[closest] - current)
    ) {
      closest = i;
    }
  }
  const next = Math.min(
    NOTE_FONT_SIZES.length - 1,
    Math.max(0, closest + dir),
  );
  return NOTE_FONT_SIZES[next];
}

const mix = (color: string, pct: number, base: string) =>
  `color-mix(in srgb, ${color} ${pct}%, ${base})`;

interface NoteTones {
  bg: string;
  ink: string;
  /** The card's outline. */
  line: string;
  header: string;
  headerLine: string;
}

/**
 * The colors a note is drawn with. No color and palette colors are built from
 * theme tokens, so those notes restyle with the theme. A custom color is the one
 * fixed case: the user asked for that exact color, so it's painted as picked and
 * only the ink adapts.
 */
function noteTones(color: NoteColor | null): NoteTones {
  const sheet = "var(--surface-solid)";
  if (color === null) {
    return {
      bg: sheet,
      ink: "var(--text)",
      line: "var(--accent)",
      header: mix("var(--accent)", 12, sheet),
      headerLine: mix("var(--accent)", 45, "transparent"),
    };
  }
  if (isCustomColor(color)) {
    const ink = inkOn(color);
    return {
      bg: color,
      ink,
      line: mix(ink, 32, color),
      header: mix(ink, 9, color),
      headerLine: mix(ink, 22, color),
    };
  }
  const hue = NOTE_HUES[color];
  return {
    bg: mix(hue, 26, sheet),
    ink: "var(--text)",
    line: mix(hue, 70, sheet),
    header: mix(hue, 38, sheet),
    headerLine: mix(hue, 50, sheet),
  };
}

/**
 * CSS for a note's card. The glass variant swaps the solid fill for a
 * translucent, blurred one.
 */
export function noteStyle(
  color: NoteColor | null,
  glass: boolean,
): CSSProperties {
  const { bg, ink, line } = noteTones(color);
  const card: CSSProperties = { color: ink, border: `1px solid ${line}` };
  return glass
    ? {
        ...card,
        // A custom color's ink was chosen against that color, so let less of the
        // board through than a themed card, whose ink suits the board anyway.
        background: mix(bg, isCustomColor(color) ? 80 : 55, "transparent"),
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
      }
    : { ...card, background: bg };
}

/**
 * The note's title block: the header strip is one step stronger than the card,
 * closed by a hairline, so the controls sit in a ruled cell instead of floating
 * over the text. Mirrors the way chrome separates areas with a line, not a gap.
 */
export function noteHeaderStyle(
  color: NoteColor | null,
  glass: boolean,
): CSSProperties {
  const { header, headerLine } = noteTones(color);
  return {
    background: glass ? "transparent" : header,
    borderBottom: `1px solid ${headerLine}`,
  };
}

/** CSS for a note's text. */
export function noteTextStyle(
  note: Pick<Note, "font" | "align" | "fontSize">,
): CSSProperties {
  return {
    color: "inherit",
    fontFamily: note.font === "mono" ? "var(--mono)" : "var(--font-sans)",
    fontSize: note.fontSize,
    lineHeight: 1.3,
    textAlign: note.align,
  };
}

// ---------- row mapper ----------

const toNote = (r: NoteRow): Note => ({
  id: r.id,
  boardId: r.board_id,
  text: r.text,
  x: r.x,
  y: r.y,
  width: r.width,
  height: r.height,
  z: r.z,
  color: parseNoteColor(r.color),
  glass: r.glass !== 0,
  fontSize: r.font_size,
  font: r.font === "mono" ? "mono" : "sans",
  align: r.align === "center" || r.align === "right" ? r.align : "left",
  createdAt: r.created_at,
});

// ---------- repo ----------

export async function listNotes(boardId: string): Promise<Note[]> {
  const db = await getDb();
  const rows = await db.select<NoteRow[]>(
    "SELECT * FROM notes WHERE board_id = $1 ORDER BY z ASC, created_at ASC",
    [boardId],
  );
  return rows.map(toNote);
}

export async function createNote(
  boardId: string,
  partial: Partial<Note> & Pick<Note, "x" | "y" | "width" | "height">,
): Promise<Note> {
  const db = await getDb();
  const note: Note = {
    id: partial.id ?? uuid(),
    boardId,
    text: partial.text ?? "",
    x: partial.x,
    y: partial.y,
    width: partial.width,
    height: partial.height,
    z: partial.z ?? 0,
    color: partial.color ?? null,
    glass: partial.glass ?? false,
    fontSize: partial.fontSize ?? DEFAULT_NOTE_FONT_SIZE,
    font: partial.font ?? "sans",
    align: partial.align ?? "left",
    createdAt: partial.createdAt ?? Date.now(),
  };
  await db.execute(
    `INSERT INTO notes
       (id, board_id, text, x, y, width, height, z, color, glass, font_size, font, align, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      note.id,
      note.boardId,
      note.text,
      note.x,
      note.y,
      note.width,
      note.height,
      note.z,
      note.color,
      note.glass ? 1 : 0,
      note.fontSize,
      note.font,
      note.align,
      note.createdAt,
    ],
  );
  return note;
}

/** Patches the mutable fields of a note (text/geometry/z/style). */
export async function updateNote(
  id: string,
  patch: Partial<
    Pick<
      Note,
      | "text"
      | "x"
      | "y"
      | "width"
      | "height"
      | "z"
    >
  > &
    NoteStylePatch,
): Promise<void> {
  const cols: Record<string, string> = {
    text: "text",
    x: "x",
    y: "y",
    width: "width",
    height: "height",
    z: "z",
    color: "color",
    glass: "glass",
    fontSize: "font_size",
    font: "font",
    align: "align",
  };
  const sets: string[] = [];
  const vals: unknown[] = [];
  let i = 1;
  for (const [key, col] of Object.entries(cols)) {
    if (key in patch) {
      sets.push(`${col} = $${i++}`);
      const v = (patch as Record<string, unknown>)[key];
      // glass is a boolean in the app, 0/1 in the DB.
      vals.push(key === "glass" ? (v ? 1 : 0) : v);
    }
  }
  if (sets.length === 0) return;
  vals.push(id);
  const db = await getDb();
  await db.execute(`UPDATE notes SET ${sets.join(", ")} WHERE id = $${i}`, vals);
}

export async function deleteNote(id: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM notes WHERE id = $1", [id]);
}
