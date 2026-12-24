import { TOUR_SEEN_KEY, TOUR_VERSION } from "../lib/onboarding";
import type { NoteColorKey } from "../lib/notes";
import { DEFAULT_THEME_NAME, PRESETS } from "../lib/themes";

// The sample workspace. One finished board and a few empty tabs, laid out in
// world units for a 1440x900 window at 100% zoom.

type Execute = (sql: string, values?: unknown[]) => Promise<unknown>;

const WORKSPACE = "ws-personal"; // created by 007_workspaces.sql

const BOARDS = [
  { id: "mascots", name: "Mascots", color: "#fa3600" },
  { id: "level-art", name: "Level art", color: "#4ade80" },
  { id: "ui-refs", name: "UI refs", color: "#38bdf8" },
  { id: "logo-ideas", name: "Logo ideas", color: "#ffb81f" },
];

/** [image, x, y, width, height, rotation] */
export const ITEMS: [string, number, number, number, number, number?][] = [
  ["tornado", 48, 96, 300, 300],
  ["tornado-face", 48, 412, 300, 170],
  ["crumbs", 364, 96, 220, 220],
  ["crumbs-face", 364, 332, 282, 250],
  ["cloud", 600, 96, 220, 220],
  ["dreamer", 860, 96, 340, 340],
  ["brush", 1216, 120, 152, 152],
  ["pigeon", 690, 452, 254, 312],
  ["pigeon-face", 960, 452, 172, 130],
  ["cat", 1148, 452, 236, 217],
  ["palette", 960, 688, 240, 96],
];

const NOTES: {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: NoteColorKey;
  fontSize: number;
}[] = [
  { text: "Two dots for eyes. No mouth unless it's eating.", x: 48, y: 606, width: 250, height: 150, color: "yellow", fontSize: 20 },
  { text: "White body, black ink, one loud colour behind.", x: 330, y: 606, width: 250, height: 150, color: "pink", fontSize: 20 },
  { text: "The pigeon stays unimpressed.", x: 960, y: 594, width: 172, height: 82, color: "blue", fontSize: 14 },
  { text: "Old icon. Keep the star?", x: 1216, y: 288, width: 168, height: 110, color: "green", fontSize: 16 },
];

/** `?theme=Drafting` opens the demo in that preset. */
function themeFromUrl(): string {
  if (typeof location === "undefined") return DEFAULT_THEME_NAME;
  const name = new URLSearchParams(location.search).get("theme") ?? "";
  return name in PRESETS ? name : DEFAULT_THEME_NAME;
}

export async function seed(execute: Execute): Promise<void> {
  await execute("UPDATE workspaces SET name = $1 WHERE id = $2", ["Studio", WORKSPACE]);

  for (const [position, b] of BOARDS.entries()) {
    await execute(
      `INSERT INTO boards (id, workspace_id, name, created_at, updated_at, color, position)
       VALUES ($1,$2,$3,$4,$4,$5,$6)`,
      [b.id, WORKSPACE, b.name, position, b.color, position],
    );
  }

  const board = BOARDS[0].id;
  for (const [z, [image, x, y, width, height, rotation = 0]] of ITEMS.entries()) {
    await execute(
      `INSERT INTO items (id, board_id, file_path, x, y, width, height, rotation, z, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
      [`demo-${image}`, board, `images/${image}.webp`, x, y, width, height, rotation, z],
    );
  }
  for (const [z, n] of NOTES.entries()) {
    await execute(
      `INSERT INTO notes (id, board_id, text, x, y, width, height, z, color, font_size, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$8)`,
      [`demo-note-${z}`, board, n.text, n.x, n.y, n.width, n.height, z, n.color, n.fontSize],
    );
  }

  const setting = "INSERT INTO settings (workspace_id, key, value) VALUES ($1,$2,$3)";
  await execute(setting, [WORKSPACE, "board.activeId", board]);
  await execute(setting, [WORKSPACE, "theme.name", themeFromUrl()]);
  await execute(setting, [null, TOUR_SEEN_KEY, TOUR_VERSION]);
}
