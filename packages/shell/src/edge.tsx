// The edge a person drags to resize something. Rows S16 and S17, Dec 4: the columns and the floats share it.
// It is a separator a screen reader can name. The arrow keys move it a step, Home and End take it to its ends, and
// Enter or a double click puts it back. While it is dragged, the whole page shows the resize pointer and selects no
// words, and nothing on the shell eases: the column follows the pointer at once.
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef } from "react";
import { cx } from "@wxbase/ui";

export type EdgeProps = {
  /** Its name for a screen reader, like The rail's width. */
  label: string;
  /** x drags across, for a column or a float's side. y drags down, for a float's bottom. */
  axis: "x" | "y";
  /** 1 when dragging right or down makes it bigger. -1 when it makes it smaller, like the pane's left edge, or a sheet's top. */
  sign: 1 | -1;
  /** Its size when a drag starts. */
  from: () => number;
  onDrag: (asked: number) => void;
  onDrop: (asked: number) => void;
  /** An arrow key: one step bigger, or one smaller. */
  onStep: (dir: 1 | -1) => void;
  onEnd?: (end: "min" | "max") => void;
  onReset?: () => void;
  value?: number;
  min?: number;
  max?: number;
  /** A grip that shows before the edge is touched, so a person can see it is there. Row S16. */
  grip?: boolean;
  className?: string;
  style?: CSSProperties;
  /** What it is, for the page: rail, pane, or a float's side. */
  kind: string;
};

export function Edge({ label, axis, sign, from, onDrag, onDrop, onStep, onEnd, onReset, value, min, max, grip = false, className, style, kind }: EdgeProps) {
  const start = useRef<{ at: number; size: number } | null>(null);
  const at = (e: PointerEvent<HTMLDivElement>) => (axis === "x" ? e.clientX : e.clientY);
  const asked = (e: PointerEvent<HTMLDivElement>, s: { at: number; size: number }) => s.size + sign * (at(e) - s.at);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // No text selection. Selected text, pressed and moved, starts the browser's own drag, which cancels this one.
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // A pointer that is already gone cannot be held.
    }
    start.current = { at: at(e), size: from() };
    document.documentElement.dataset["wxDragging"] = axis;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (s) onDrag(asked(e, s));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s) return;
    start.current = null;
    delete document.documentElement.dataset["wxDragging"];
    onDrop(asked(e, s));
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const bigger = axis === "x" ? (sign === 1 ? "ArrowRight" : "ArrowLeft") : sign === 1 ? "ArrowDown" : "ArrowUp";
    const smaller = axis === "x" ? (sign === 1 ? "ArrowLeft" : "ArrowRight") : sign === 1 ? "ArrowUp" : "ArrowDown";
    if (e.key === bigger) onStep(1);
    else if (e.key === smaller) onStep(-1);
    else if (e.key === "Home" && onEnd) onEnd("min");
    else if (e.key === "End" && onEnd) onEnd("max");
    else if (e.key === "Enter" && onReset) onReset();
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="separator"
      aria-orientation={axis === "x" ? "vertical" : "horizontal"}
      aria-label={label}
      aria-valuenow={value === undefined ? undefined : Math.round(value)}
      aria-valuemin={min === undefined ? undefined : Math.round(min)}
      aria-valuemax={max === undefined ? undefined : Math.round(max)}
      tabIndex={0}
      data-wx-edge={kind}
      data-axis={axis}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={onReset}
      onKeyDown={key}
      style={style}
      className={cx("wx-edge", className)}
    >
      <span aria-hidden="true" className="wx-edge-line" />
      {grip ? <span aria-hidden="true" className="wx-edge-grip" /> : null}
    </div>
  );
}
