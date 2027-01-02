import { type PointerEvent, type ReactNode, useId } from "react";
import { cx } from "./cx";

/** What the header does when it is dragged. The float that owns the frame moves itself. */
export type DragHandlers = {
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
};

export type FloatFrameProps = {
  /** Where it came from, like "Reminders". */
  crumb?: string;
  /** Step 2.25, row S17: too narrow for a title beside its buttons, so the title goes under them, whole. */
  narrow?: boolean;
  title: string;
  onClose: () => void;
  /** Buttons beside the close, like Pin and Snap. */
  controls?: ReactNode;
  /** Drag the header to move the float. Row S2. */
  drag?: DragHandlers;
  footer?: ReactNode;
  /** A person just opened it, so it grows from what opened it. One on screen when the page loads does not. Row L6. */
  grows?: boolean;
  /**
   * Row S7a, Nate's ruling of Dec 7: "A float says, in words I can see, what happens to it when I open something
   * else." A quiet line under the title.
   */
  lasts?: string | undefined;
  className?: string;
  children: ReactNode;
};

/**
 * The frame every float uses: where it came from, its title, its controls, a close, its body, and its actions.
 * Opening one never leaves the layout, row S2.
 */
export function FloatFrame({ narrow = false, crumb, title, onClose, controls, drag, footer, grows = true, lasts, className, children }: FloatFrameProps) {
  const titleId = useId();
  // Step 2.60: its body keeps a line or two. Where a phone on its side has no room for that with the head and the foot, the whole of it scrolls.
  // The foot was cut off there, with Open the full record in it.
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      data-grows={grows ? "" : undefined}
      className={cx("wx-float grid max-h-full grid-rows-[auto_minmax(var(--wx-space-6),1fr)_auto] overflow-x-hidden overflow-y-auto rounded-lg border border-border-2 bg-surface shadow-lifted wrap-anywhere", className)}
    >
      <header
        data-float-header=""
        onPointerDown={drag?.onPointerDown}
        onPointerMove={drag?.onPointerMove}
        onPointerUp={drag?.onPointerUp}
        className={cx("grid gap-px border-b border-border px-3 py-2", drag && "cursor-grab touch-none select-none")}
      >
        {/* Step 1.103, row S17: a long title runs around the buttons, so its second line has the float's full width. It kept
            to the room beside them, and took three lines in half the head. */}
        <div data-float-head="" className="flow-root">
          <div className="float-right ml-2 flex items-center gap-2">
            {controls}
            <button type="button" onClick={onClose} aria-label="Close" className="wx-btn grid size-6 shrink-0 place-items-center rounded-sm text-text-2 hover:text-text">
              ×
            </button>
          </div>
          <div>
            {crumb ? <span className="block font-num text-xs text-text-2">{crumb}</span> : null}
            <h2 id={titleId} className={cx("m-0 font-display text-md font-label text-pretty", narrow && "clear-right")}>
              {title}
            </h2>
          </div>
        </div>
        {/* Step 1.27, Nate's note on keep-open-lines: "Give it the float's full width, on its own row under the title and
            the buttons. One line at the float's smallest width." */}
        {lasts ? (
          <span data-float-lasts="" className="block text-xs whitespace-nowrap text-text-2">
            {lasts}
          </span>
        ) : null}
      </header>
      {/* Step 2.25: a shade at the end that holds more. A sheet dragged small ended after a whole row, and looked complete. */}
      <div data-float-body="" className="wx-more overflow-auto px-3 py-2 text-sm">{children}</div>
      {footer ? <footer className="flex flex-wrap gap-2 border-t border-border px-3 py-2">{footer}</footer> : null}
    </section>
  );
}
