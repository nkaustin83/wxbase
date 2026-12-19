import { type EntityView, isNote, isPlace, piecesOf, type Pointer, type Ref, type Sentence } from "@wxbase/contracts";
import { cx, FloatFrame } from "@wxbase/ui";
import { type ComponentProps, createContext, type FocusEvent, type PointerEvent, type ReactNode, use, useEffect, useLayoutEffect, useRef, useState } from "react";
import { EntityBody } from "./floats";
import { NoteMark } from "./notes";
import { TalkMark } from "./talk";
import { opensRef } from "./opens";

// Mentions. Step 1.14, row S21. A record named in a sentence carries the link. Point at it and its float shows as a
// preview after a short pause. Move away and it goes. Click and it stays, as a float. On a phone, a tap opens it in the
// sheet. A mention never changes the stage and never adds to Back's history. Nate's answers, Dec 5: "400ms to show,
// 250ms to hide, and focus works like hover." "The preview stays while the pointer is on it, so I can move into it and
// click." "Once one preview is showing, the next mention shows its preview at once." His pick of the mark: "Dotted."
// Built from the lab's prototype, which is gone now that he picked.

/** Row S21's two clocks. */
export const SHOW_MS = 400;
export const HIDE_MS = 250;

type Peek = {
  enter: (r: Ref, el: HTMLElement) => void;
  leave: () => void;
  keep: (r: Ref, el: HTMLElement) => void;
};
const PeekContext = createContext<Peek | null>(null);

const sameRecord = (a: Pointer, b: Pointer) => a.app === b.app && a.type === b.type && a.id === b.id;

type MentionProps = { to: Ref; children: ReactNode } & Omit<ComponentProps<"button">, "type" | "onClick" | "onPointerEnter" | "onPointerLeave" | "onFocus" | "onBlur" | "ref">;

/** A record named in a sentence. It wears the mark of everything that opens a record: a dotted line, solid when pointed at. */
export function Mention({ to, children, className, ...rest }: MentionProps) {
  const peek = use(PeekContext);
  if (!peek) throw new Error("A mention is drawn inside Mentions, which shows its preview and opens its float.");
  const enter = (e: PointerEvent<HTMLButtonElement> | FocusEvent<HTMLButtonElement>) => {
    // A phone has no pointing: its tap opens the record in the sheet.
    if ("pointerType" in e && e.pointerType === "touch") return;
    // Row S28: a note is the shell's own, and no app reads it, so a link to one opens it with no preview. A note shared
    // into a channel links back to the note, and only the person who wrote it can open that.
    if (isNote(to)) return;
    // Step 1.58, Lines' door 20: a place of the app's is no record, so it has nothing to preview. A click goes there.
    if (isPlace(to)) return;
    peek.enter(to, e.currentTarget);
  };
  const mention = (
    <button
      {...rest}
      type="button"
      data-mention=""
      ref={opensRef(to)}
      onPointerEnter={enter}
      onPointerLeave={peek.leave}
      onFocus={enter}
      onBlur={peek.leave}
      onClick={(e) => peek.keep(to, e.currentTarget)}
      className={cx("wx-btn wx-opens inline p-0 text-left text-[length:inherit] text-[color:inherit]", className)}
    >
      {children}
    </button>
  );
  // Row S28: a mentioned record with a note wears the folded corner after its words. Row S7e: one with talk, the speech mark.
  return (
    <>
      {mention}
      <NoteMark of={to} inline />
      <TalkMark of={to} />
    </>
  );
}

/** A sentence, drawn with its mentions. Plain words name nothing. */
export function Said({ s }: { s: Sentence }) {
  // A sentence's pieces never change order, so where each one sits is its key.
  return (
    <>
      {piecesOf(s).map((p, i) =>
        p.to ? (
          <Mention key={i} to={p.to}>
            {p.text}
          </Mention>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

type Shown = { ref: Ref; at: DOMRect; view: EntityView | "missing" | null };

/** Below the mention, or above it when there is little room below. Kept on the screen once its width is known. */
function placeOf(at: DOMRect, width: number) {
  const gap = 6;
  const left = Math.max(gap, Math.min(at.left, window.innerWidth - width - gap));
  const below = at.bottom + gap;
  return below < window.innerHeight * 0.6 ? { left, top: below } : { left, bottom: window.innerHeight - at.top + gap };
}

/**
 * Holds the one preview: which record, where, and its two clocks. Mentions anywhere inside it peek and keep. It is
 * given how to read a record, and how to open one as a float, which on a phone is the sheet.
 */
export function Mentions({ resolve, onOpen, children }: { resolve: (p: Pointer) => Promise<EntityView>; onOpen: (r: Ref, from?: DOMRect) => void; children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const timer = useRef<number | undefined>(undefined);
  // Whether a preview is up, for the handlers. While one is, the next mention shows its own at once.
  const up = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const stop = () => window.clearTimeout(timer.current);
  const show = (r: Ref, el: HTMLElement) => {
    up.current = true;
    setShown({ ref: r, at: el.getBoundingClientRect(), view: null });
    resolve(r)
      .then((view) => setShown((s) => (s && sameRecord(s.ref, r) ? { ...s, view } : s)))
      .catch(() => setShown((s) => (s && sameRecord(s.ref, r) ? { ...s, view: "missing" } : s)));
  };
  const hide = () => {
    stop();
    up.current = false;
    setShown(null);
  };
  const later = () => {
    stop();
    if (up.current) timer.current = window.setTimeout(hide, HIDE_MS);
  };
  const peek: Peek = {
    enter: (r, el) => {
      stop();
      if (up.current) show(r, el);
      else timer.current = window.setTimeout(() => show(r, el), SHOW_MS);
    },
    leave: later,
    keep: (r, el) => {
      hide();
      onOpen(r, el.getBoundingClientRect());
    },
  };

  // Esc hides the preview, and only the preview. The float under it is left, since this Esc is used.
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !up.current) return;
      e.preventDefault();
      hide();
    };
    document.addEventListener("keydown", esc, true);
    return () => document.removeEventListener("keydown", esc, true);
  });

  // Its width, once drawn, so it is kept on the screen. Read before the paint, so it never shows off the edge.
  useLayoutEffect(() => {
    const w = box.current?.offsetWidth ?? 0;
    if (shown && w !== width) setWidth(w);
  }, [shown, width]);

  return (
    <PeekContext value={peek}>
      {children}
      {shown ? (
        <div
          ref={box}
          data-mention-preview=""
          onPointerEnter={stop}
          onPointerLeave={later}
          onFocusCapture={stop}
          onBlurCapture={(e) => {
            if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) later();
          }}
          style={placeOf(shown.at, width)}
          className="wx-preview fixed z-50 flex w-[min(calc(var(--wx-space-7)*7),calc(100%-var(--wx-space-4)*2))]"
        >
          <FloatFrame crumb="A preview" title={shown.view && shown.view !== "missing" ? shown.view.title : shown.ref.label} onClose={hide} className="w-full">
            {shown.view === "missing" ? (
              <p className="m-0 text-text-2">This app cannot open it.</p>
            ) : shown.view ? (
              <EntityBody
                view={shown.view}
                onOpen={(r, from) => {
                  hide();
                  onOpen(r, from);
                }}
              />
            ) : (
              <p className="m-0 text-text-2">Opening.</p>
            )}
          </FloatFrame>
        </div>
      ) : null}
    </PeekContext>
  );
}
