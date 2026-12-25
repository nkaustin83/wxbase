import { type Piece, piecesOf, type Ref, type Sentence } from "@wxbase/contracts";
import { cx } from "@wxbase/ui";
import { type ComponentProps, createContext, type CSSProperties, Fragment, type ReactNode, use } from "react";
import { NoteMark } from "./notes";
import { opensRef } from "./opens";
import { sentencesOf, Whole } from "./sentences";
import { TalkMark } from "./talk";

// Mentions. Step 1.14, row S21. A record named in a sentence carries the link. A click opens it as a float, and on a phone
// a tap opens it in the sheet. A mention never changes the stage and never adds to Back's history. Nate's pick of the
// mark: "Dotted." Step 1.67, his pick of Dec 19: "Only on a click or a tap, everywhere". Until then, pointing at a mention
// or tabbing to it showed a preview.

type Open = (r: Ref, from?: DOMRect) => void;
const OpenContext = createContext<Open | null>(null);

type MentionProps = {
  to: Ref;
  children: ReactNode;
  /** Step 1.103, row 32 of Lines' door list: a comma or a period right after it. It stays on the mention's last line. */
  mark?: string | undefined;
} & Omit<ComponentProps<"button">, "type" | "onClick" | "ref">;

/**
 * Step 1.65, row S23: a hold on a mention opens WX's menu, so the phone must not take the hold to select its words or show a
 * callout of its own. The page's rule for this, `.wx-shell button`, cannot reach inside a Canvas, so a mention carries it.
 */
const HELD: CSSProperties = { userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" };

// A mention is a press, and a line may end on either side of one. So the mark after it could stand alone on the next line.
// No line ends inside HOLDS. The mention still breaks inside itself, and leaves room at its side for what follows it.
const HOLDS: CSSProperties = { whiteSpace: "nowrap" };
const HELD_IN: CSSProperties = { whiteSpace: "normal", maxWidth: "calc(100% - var(--wx-space-2) - var(--wx-marks-room, 0px))" };

/** A sentence's piece, with the mark that must stay beside it when it is a mention. */
export type SaidPiece = Piece & { mark?: string };

/** A sentence's pieces, each mark right after a mention moved onto it. `then` is what the sentence ends with. Step 1.103. */
export function saidPieces(s: Sentence, then = ""): SaidPiece[] {
  const pieces = piecesOf(s);
  const out: SaidPiece[] = [];
  for (const p of then ? [...pieces, { text: then }] : pieces) {
    const before = out.at(-1);
    const mark = before?.to && !p.to ? (/^[.,;:!?)\]]+/.exec(p.text)?.[0] ?? "") : "";
    if (before && mark) before.mark = (before.mark ?? "") + mark;
    if (p.to || p.text.length > mark.length) out.push({ ...p, text: p.text.slice(mark.length) });
  }
  return out;
}

/**
 * The pieces of each sentence, where the words hold more than one. A sentence that ends inside a mention goes on into the
 * next, so a mention is never cut. The space between two is outside both. Step 2.15, row S17.
 */
export function saidSentences(pieces: readonly SaidPiece[]): SaidPiece[][] {
  const full = pieces.map((p) => p.text + (p.mark ?? "")).join("");
  const starts: number[] = [];
  let from = 0;
  for (const says of sentencesOf(full)) {
    from = full.indexOf(says, from);
    starts.push(from);
    from += says.length;
  }
  const out: SaidPiece[][] = [];
  let at = 0;
  for (const p of pieces) {
    const end = at + p.text.length + (p.mark ?? "").length;
    // Where this piece is cut: plain words at each sentence that starts in them, a mention only before it.
    const cuts = p.to ? (starts.includes(at) ? [at] : []) : starts.filter((s) => s >= at && s < end);
    const edges = [...(cuts[0] === at ? [] : [at]), ...cuts, end];
    for (const [i, a] of edges.slice(0, -1).entries()) {
      const opens = cuts.includes(a) || !out.length;
      const here = p.to ? p : { ...p, text: full.slice(a, edges[i + 1]) };
      if (opens) out.push([here]);
      else out.at(-1)?.push(here);
    }
    at = end;
  }
  const ended = out.map((s) => {
    const last = s.at(-1);
    return last && !last.to ? [...s.slice(0, -1), { ...last, text: last.text.trimEnd() }].filter((p) => p.to || p.text) : s;
  });
  // Space before the first word is no sentence.
  return ended.filter((s) => s.length);
}

/** Words that may hold a link, each sentence whole where it fits. One sentence is drawn in the line it stands in. */
export function InSentences({ pieces, draw }: { pieces: readonly SaidPiece[]; draw: (p: SaidPiece, at: number) => ReactNode }) {
  const said = saidSentences(pieces);
  if (said.length < 2) return pieces.map(draw);
  // A text's sentences never change order, so where each one sits is its key.
  return said.map((s, i) => (
    <Fragment key={i}>
      {i ? " " : null}
      <Whole>{s.map(draw)}</Whole>
    </Fragment>
  ));
}

/** A record named in a sentence. It wears the mark of everything that opens a record: a dotted line, solid when pointed at. */
export function Mention({ to, children, mark, className, style, ...rest }: MentionProps) {
  const open = use(OpenContext);
  if (!open) throw new Error("A mention is drawn inside Mentions, which opens its float.");
  // Row S28: a mentioned record with a note wears the folded corner after its words. Row S7e: one with talk, the speech mark.
  const drawn = (
    <>
      <button
        {...rest}
        type="button"
        data-mention=""
        style={{ ...HELD, ...(mark ? HELD_IN : null), ...style }}
        ref={opensRef(to)}
        onClick={(e) => open(to, e.currentTarget.getBoundingClientRect())}
        className={cx("wx-btn wx-opens inline p-0 text-left text-[length:inherit] text-[color:inherit]", className)}
      >
        {children}
      </button>
      <NoteMark of={to} inline />
      <TalkMark of={to} />
      {mark}
    </>
  );
  return mark ? (
    <span data-held="" style={HOLDS}>
      {drawn}
    </span>
  ) : (
    drawn
  );
}

/** A sentence, drawn with its mentions. Plain words name nothing. `then` is the mark it ends with, if its words have none. */
export function Said({ s, then }: { s: Sentence; then?: string }) {
  // A sentence's pieces never change order, so where each one sits is its key.
  return (
    <InSentences
      pieces={saidPieces(s, then)}
      draw={(p, i) =>
        p.to ? (
          <Mention key={i} to={p.to} mark={p.mark}>
            {p.text}
          </Mention>
        ) : (
          <span key={i}>{p.text}</span>
        )
      }
    />
  );
}

/** Gives every mention inside it the way to open its record: as a float, which on a phone is the sheet. */
export function Mentions({ onOpen, children }: { onOpen: Open; children: ReactNode }) {
  return <OpenContext value={onOpen}>{children}</OpenContext>;
}
