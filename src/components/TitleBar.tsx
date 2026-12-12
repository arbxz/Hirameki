import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useBoardStore } from "../store/boardStore";
import { useWorkspaceStore } from "../store/workspaceStore";
import { platform } from "../lib/platform";

// The window's title bar. On Windows the OS frame is off (decorations:false in
// tauri.conf.json) and this bar draws the caption buttons. On macOS the frame
// stays on with an overlay title bar (tauri.macos.conf.json): the system draws
// the traffic lights over this bar's left end, so the bar leaves them room and
// draws no buttons of its own.
//
// The whole bar is the drag region (data-tauri-drag-region="deep"); Tauri skips
// buttons inside it, and handles double-click to maximize itself, the way each
// OS does it (on mouse-up on macOS, so a moved double-click is cancelled).
//
// The glyphs are drawn here rather than taken from the icon set: at 10px an
// icon-font minus, square and cross come out at three different weights and
// optical sizes, which looks accidental next to the app's hairline chrome.
// These are one shape language — a 1px stroke on a 10px box — and they take
// their colour from the button, so every theme gets them right.

// Resolved lazily, and tolerantly. getCurrentWindow() throws when there is no
// Tauri window, and at module scope that took the whole app down with it: the
// front end served by `pnpm dev` rendered a blank page instead of the shell.
// Outside Tauri the bar still draws and its controls simply do nothing, which
// is what makes the UI reviewable in a plain browser.
let cachedWindow: ReturnType<typeof getCurrentWindow> | null | undefined;

function appWindow() {
  if (cachedWindow === undefined) {
    try {
      cachedWindow = getCurrentWindow();
    } catch {
      cachedWindow = null;
    }
  }
  return cachedWindow;
}

const GLYPH = {
  stroke: "currentColor",
  strokeWidth: 1,
  fill: "none",
  vectorEffect: "non-scaling-stroke",
} as const;

function Glyph({ kind }: { kind: "minimize" | "maximize" | "restore" }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      {kind === "minimize" && <path d="M0.5 5.5 H9.5" {...GLYPH} />}
      {kind === "maximize" && <rect x="0.5" y="0.5" width="9" height="9" {...GLYPH} />}
      {kind === "restore" && (
        <>
          {/* the window behind, peeking out top-right */}
          <path d="M2.5 2.5 V0.5 H9.5 V7.5 H7.5" {...GLYPH} />
          <rect x="0.5" y="2.5" width="7" height="7" {...GLYPH} />
        </>
      )}
    </svg>
  );
}

function CloseGlyph() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M0.5 0.5 L9.5 9.5 M9.5 0.5 L0.5 9.5" {...GLYPH} />
    </svg>
  );
}

export function TitleBar() {
  const [maximized, setMaximized] = useState(false);
  // Fullscreen hides the traffic lights, so the room left for them goes too.
  const [fullscreen, setFullscreen] = useState(false);
  // An unfocused window steps back: same layout, less ink. Matches the way
  // notes and canvas items stay calm until they're the thing being used.
  const [focused, setFocused] = useState(true);
  const boardName = useBoardStore((s) => s.board?.name ?? null);
  // Workspace then board: the title is the one place the whole path is visible,
  // and with workspaces the board alone no longer says where you are.
  const workspaceName = useWorkspaceStore((w) => {
    const active = w.workspaces.find((x) => x.id === w.activeId);
    return active?.name ?? null;
  });

  useEffect(() => {
    const w = appWindow();
    if (!w) return;
    const unlisten: Array<() => void> = [];
    const readSize = () => {
      void w.isMaximized().then(setMaximized);
      void w.isFullscreen().then(setFullscreen);
    };
    readSize();
    void w.onResized(readSize).then((u) => unlisten.push(u));
    void w.onFocusChanged(({ payload }) => setFocused(payload))
      .then((u) => unlisten.push(u));
    return () => {
      for (const u of unlisten) u();
    };
  }, []);

  const button =
    "titlebar-control grid h-full w-[46px] place-items-center text-[var(--text-dim)] hover:text-[var(--text)]";
  const mac = platform === "mac";

  return (
    <div
      data-tauri-drag-region="deep"
      className={`flex h-8 shrink-0 select-none items-center justify-between border-b border-[var(--border)] bg-[var(--surface-solid)] ${
        mac && !fullscreen ? "pl-[90px]" : "pl-3"
      } ${focused ? "" : "opacity-60"}`}
    >
      <span className="ui-mono flex min-w-0 items-baseline gap-2 text-[11px] text-[var(--text-dim)]">
        <span className="text-[var(--text)]">Hirameki</span>
        {workspaceName && (
          <>
            <span aria-hidden="true">·</span>
            <span className="max-w-40 truncate">{workspaceName}</span>
          </>
        )}
        {boardName && (
          <>
            <span aria-hidden="true">·</span>
            {/* The board reads brighter than the workspace holding it: both are
                where you are, but the board is what you are looking at. */}
            <span className="max-w-56 truncate text-[var(--text)]">{boardName}</span>
          </>
        )}
      </span>

      {!mac && (
        <div className="flex h-full">
          <button
            aria-label="Minimize"
            title="Minimize"
            onClick={() => void appWindow()?.minimize()}
            className={button}
          >
            <Glyph kind="minimize" />
          </button>
          <button
            aria-label={maximized ? "Restore" : "Maximize"}
            title={maximized ? "Restore" : "Maximize"}
            onClick={() => void appWindow()?.toggleMaximize()}
            className={button}
          >
            <Glyph kind={maximized ? "restore" : "maximize"} />
          </button>
          <button
            aria-label="Close"
            title="Close"
            onClick={() => void appWindow()?.close()}
            // Red on hover is the one place the app leaves its palette: closing
            // is the only irreversible control in the window, and every desktop
            // signals it the same way.
            className="titlebar-control danger grid h-full w-[46px] place-items-center text-[var(--text-dim)]"
          >
            <CloseGlyph />
          </button>
        </div>
      )}
    </div>
  );
}
