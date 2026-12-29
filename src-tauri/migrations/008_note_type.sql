-- Per-note typeface and alignment. Both default to how every note looked before
-- this migration, so existing notes don't change.
-- `color` needs no change: it now also holds a "#rrggbb" the user picked.
ALTER TABLE notes ADD COLUMN font  TEXT NOT NULL DEFAULT 'sans'; -- 'sans' | 'mono'
ALTER TABLE notes ADD COLUMN align TEXT NOT NULL DEFAULT 'left'; -- 'left' | 'center' | 'right'
