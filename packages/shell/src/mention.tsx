import { piecesOf, type Ref, type Sentence } from "@wxbase/contracts";
import { cx } from "@wxbase/ui";
import { type ComponentProps, createContext, type CSSProperties, type ReactNode, use } from "react";
import { NoteMark } from "./notes";
import { opensRef } from "./opens";
import { TalkMark } from "./talk";

// Mentions. Step 1.14, row S21. A record named in a sentence carries the link. A click opens it as a float, and on a phone
// a tap opens it in the sheet. A mention never changes the stage and never adds to Back's history. Nate's pick of the
// mark: "Dotted." Step 1.67, his pick of Dec 19: "Only on a click or a tap, everywhere". Until then, pointing at a mention
// or tabbing to it showed a preview.

type Open = (r: Ref, from?: DOMRect) => void;
const OpenContext = createContext<Open | null>(null);

type MentionProps = { to: Ref; children: ReactNode } & Omit<ComponentProps<"button">, "type" | "onClick" | "ref">;

/**
 * Step 1.65, row S23: a hold on a mention opens WX's menu, so the phone must not take the hold to select its words or show a
 * callout of its own. The page's rule for this, `.wx-shell button`, cannot reach inside a Canvas, so a mention carries it.
 */
const HELD: CSSProperties = { userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" };

/** A record named in a sentence. It wears the mark of everything that opens a record: a dotted line, solid when pointed at. */
export function Mention({ to, children, className, style, ...rest }: MentionProps) {
  const open = use(OpenContext);
  if (!open) throw new Error("A mention is drawn inside Mentions, which opens its float.");
  // Row S28: a mentioned record with a note wears the folded corner after its words. Row S7e: one with talk, the speech mark.
  return (
    <>
      <button
        {...rest}
        type="button"
        data-mention=""
        style={{ ...HELD, ...style }}
        ref={opensRef(to)}
        onClick={(e) => open(to, e.currentTarget.getBoundingClientRect())}
        className={cx("wx-btn wx-opens inline p-0 text-left text-[length:inherit] text-[color:inherit]", className)}
      >
        {children}
      </button>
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

/** Gives every mention inside it the way to open its record: as a float, which on a phone is the sheet. */
export function Mentions({ onOpen, children }: { onOpen: Open; children: ReactNode }) {
  return <OpenContext value={onOpen}>{children}</OpenContext>;
}
