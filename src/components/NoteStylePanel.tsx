import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { AlignCenter, AlignLeft, AlignRight, Pipette } from "lucide-react";
import { useBoardStore } from "../store/boardStore";
import {
  NOTE_COLOR_KEYS,
  NOTE_HUES,
  inkOn,
  isCustomColor,
  type CustomNoteColor,
  type Note,
  type NoteAlign,
  type NoteColor,
} from "../lib/notes";

// A note's style controls: color, background, typeface, alignment. It sits
// beside the note rather than over it, so every change is visible as it's made.
//
// The panel is a child of the note, so it follows it on a pan or drag, but it's
// chrome: scaled by 1/zoom, it keeps one size on screen at any canvas zoom.

const WIDTH = 216;
const GAP = 8;
/** Clear of the title bar and the board tabs. */
const TOP_MARGIN = 56;

const ALIGNMENTS: { value: NoteAlign; label: string; icon: ReactNode }[] = [
  { value: "left", label: "Align left", icon: <AlignLeft size={14} /> },
  { value: "center", label: "Align centre", icon: <AlignCenter size={14} /> },
  { value: "right", label: "Align right", icon: <AlignRight size={14} /> },
];

function Segments<T extends string | boolean>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: { value: T; label: string; icon?: ReactNode }[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="mono-label">{label}</span>
      <div
        role="group"
        aria-label={label}
        className="flex w-[118px] divide-x divide-[var(--line-strong)] border border-[var(--line-strong)]"
      >
        {options.map((o) => (
          <button
            key={String(o.value)}
            className={`grid h-7 flex-1 place-items-center text-xs ${
              o.value === value ? "tab-active" : ""
            }`}
            aria-pressed={o.value === value}
            aria-label={o.icon ? o.label : undefined}
            title={o.icon ? o.label : undefined}
            onClick={() => o.value !== value && onPick(o.value)}
          >
            {o.icon ?? o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function NoteStylePanel({
  note,
  zoom,
  noteRef,
  toggleRef,
  onClose,
}: {
  note: Note;
  zoom: number;
  noteRef: RefObject<HTMLElement | null>;
  toggleRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const setNoteStyle = useBoardStore((s) => s.setNoteStyle);
  const panelRef = useRef<HTMLDivElement>(null);
  // Offset from the note's top-left corner, in screen px.
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  // Right of the note, else left of it, else over it; then kept on screen.
  // Placed once, on open: after that it moves with the note.
  useLayoutEffect(() => {
    const n = noteRef.current?.getBoundingClientRect();
    if (!n || !panelRef.current) return;
    const height = panelRef.current.offsetHeight;
    const maxX = window.innerWidth - WIDTH - GAP;
    let x = n.right + GAP;
    if (x > maxX) x = n.left - WIDTH - GAP;
    if (x < GAP) x = maxX;
    const y = Math.max(
      TOP_MARGIN,
      Math.min(n.top, window.innerHeight - height - GAP),
    );
    setOffset({ x: x - n.left, y: y - n.top });
  }, [noteRef]);

  // Close on a press anywhere else, or on Escape. Both listen in the capture
  // phase: the canvas stops some of these events before they bubble this far.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      // The toggle closes the panel itself; closing here too would reopen it.
      if (panelRef.current?.contains(t) || toggleRef.current?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // don't also clear the canvas selection
      toggleRef.current?.focus();
      onClose();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [toggleRef, onClose]);

  const custom = isCustomColor(note.color) ? note.color : null;
  const ring = (on: boolean) =>
    on ? "outline outline-2 outline-offset-2 outline-[var(--accent)]" : "";

  const swatch = (color: NoteColor | null, label: string, fill: string) => (
    <button
      key={label}
      className={`swatch h-[18px] w-[18px] rounded-full ring-1 ring-[var(--line-strong)] ${ring(note.color === color)}`}
      style={{ background: fill }}
      aria-label={label}
      aria-pressed={note.color === color}
      title={label}
      onClick={() => note.color !== color && setNoteStyle(note.id, { color })}
    />
  );

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Note style"
      className="chrome-solid absolute left-0 top-0 z-10 flex cursor-default flex-col gap-2.5 p-3 text-[var(--text)]"
      style={{
        width: WIDTH,
        transform: `translate(${offset.x / zoom}px, ${offset.y / zoom}px) scale(${1 / zoom})`,
        transformOrigin: "0 0",
      }}
    >
      <span className="mono-label">Colour</span>
      <div className="flex items-center justify-between pb-1">
        {swatch(null, "Theme", "var(--surface-solid)")}
        {NOTE_COLOR_KEYS.map((key) =>
          swatch(key, key[0].toUpperCase() + key.slice(1), NOTE_HUES[key]),
        )}
        <label
          className={`swatch relative grid h-[18px] w-[18px] place-items-center rounded-full ring-1 ring-[var(--line-strong)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--accent)] ${ring(custom !== null)}`}
          style={custom ? { background: custom, color: inkOn(custom) } : undefined}
          title="Custom colour"
        >
          <Pipette size={10} aria-hidden />
          <input
            type="color"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label="Custom colour"
            value={custom ?? (note.color ? NOTE_HUES[note.color as keyof typeof NOTE_HUES] : "#8a8a85")}
            onChange={(e) =>
              setNoteStyle(
                note.id,
                { color: e.target.value as CustomNoteColor },
                `note-color:${note.id}`,
              )
            }
          />
        </label>
      </div>

      <Segments
        label="Fill"
        options={[
          { value: false, label: "Solid" },
          { value: true, label: "Glass" },
        ]}
        value={note.glass}
        onPick={(glass) => setNoteStyle(note.id, { glass })}
      />
      <Segments
        label="Font"
        options={[
          { value: "sans", label: "Sans" },
          { value: "mono", label: "Mono" },
        ]}
        value={note.font}
        onPick={(font) => setNoteStyle(note.id, { font })}
      />
      <Segments
        label="Align"
        options={ALIGNMENTS}
        value={note.align}
        onPick={(align) => setNoteStyle(note.id, { align })}
      />
    </div>
  );
}
