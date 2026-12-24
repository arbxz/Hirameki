# Demo mode

`pnpm dev` in a plain browser opens the app on a sample workspace, with no
Rust build. Nothing is saved: a reload starts over.

- `db.ts` runs the real migrations in an in-memory SQLite (sql.js).
- `seed.ts` holds the boards, images and notes. `?theme=Drafting` (or any other
  preset) picks the theme.
- `assets.ts` serves `images/`, and keeps dropped or pasted files until reload.

Not covered: pasted image links, export and import, and updates. Those need Tauri.

None of this ships: every import of it sits behind `import.meta.env.DEV`.

The drawings in `images/` are Shadowscript Studios' own artwork. They are here
to run the demo and aren't covered by this repository's MIT licence.
