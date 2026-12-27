import { type Annotation, noteRef, type Pointer, type Ref } from "@wxbase/contracts";
import { Button, cx, Tip } from "@wxbase/ui";
import { createContext, type KeyboardEvent, use, useId, useState } from "react";
import { usePhone } from "./phone";
import { Sentences } from "./sentences";
import { floatKeyOf, keepUnsent, unsentKey, unsentOf } from "./unsent";

// Annotations, row S28. Built at step 1.17 from Nate's words and answers of Dec 5. "If I could just use mental post
// its. Shrink. Hide. Only surface when needed or searched for." His answers: "A folded corner on the thing, in quiet
// ink" "A float's foot: Add a note, beside Pin to the rail and Add to the tray" "Two tabs at the top of the side pane:
// Work and Kept" "A link, plus the thing's name and one line as they were" "Open the note as a float, with a link to
// its thing" "It stays in the Kept list, says its thing is gone, and you remove it"

const keyOf = (p: Pointer) => `${p.app}/${p.type}/${p.id}`;
/** What a mark needs: the notes on a thing, newest first, and a way to open one. */
export type NotesApi = { of: (p: Pointer) => readonly Annotation[]; open: (n: Annotation) => void };
export const NotesContext = createContext<NotesApi | null>(null);

/** A note's first words, short enough for a tip. */
const gist = (words: string) => (words.length > 120 ? `${words.slice(0, 117).trimEnd()}…` : words);

/**
 * The mark: a folded corner, in quiet ink, wherever a thing with a note shows. Not blue and not a count, rows L7 and
 * L4. Pointing at it, or reaching it with the keyboard, shows the note. Pressing it opens the note as a float.
 * At a corner, it sits in the thing's top right, so the thing must be positioned. Inline, it follows the words.
 */
export function NoteMark({ of, inline = false }: { of: Pointer; inline?: boolean }) {
  const api = use(NotesContext);
  const mine = api?.of(of) ?? [];
  const newest = mine[0];
  if (!api || !newest) return null;
  return (
    <Tip says={gist(newest.words)}>
      <button
        type="button"
        data-note-mark=""
        aria-label={mine.length === 1 ? `Has a note: ${newest.words}` : `Has notes. The newest: ${newest.words}`}
        onClick={(e) => {
          e.stopPropagation();
          api.open(newest);
        }}
        className={cx("wx-btn wx-note-mark", inline ? "wx-note-mark-inline" : "absolute top-0 right-0 z-10")}
      />
    </Tip>
  );
}

// What a card or a chip is about, so right click can offer Add a note on it. A row or a mention names its record already.
const anchors = new WeakMap<Element, Ref>();
/** Marks an element as a note's possible anchor. */
const anchorOf = (r: Ref) => (el: Element | null) => {
  if (el) anchors.set(el, r);
};
/** The thing a card or a chip is about, from the spot inside it. */
export function anchorAt(target: Element): Ref | null {
  for (const el of target.querySelectorAll("[data-note-spot]")) {
    if (el.closest("[data-menu-target]") !== target) continue;
    const r = anchors.get(el);
    if (r) return r;
  }
  return null;
}

/** Where a card or a chip keeps its mark, and says what it is about. */
export function NoteSpot({ of }: { of: Ref }) {
  return (
    <>
      <span ref={anchorOf(of)} data-note-spot="" hidden />
      <NoteMark of={of} />
    </>
  );
}

/** A note, as its float shows it, whether it is written yet or not. */
export type NoteDraft = { id: string; anchor: Ref; line?: string | undefined; words: string; comments: Annotation["comments"]; at: string; shared?: Annotation["shared"] };

/**
 * Row S28 from step 1.18: sharing a note's words into its thing's channel, as a line. Nate's answer, Dec 5: "Its own
 * thing, mine, with a way to share it into the channel as a line". share: posts the line, and answers why not, or null.
 * open: its thing's channel, at a line it shared.
 */
export type NoteShare = { share: () => Promise<string | null>; open: (line: string) => void };

/** The newest time a note was shared, if any. Outside the component, so both compilers leave it as written. */
const lastShare = (shared: Annotation["shared"]) => shared?.reduce<NonNullable<Annotation["shared"]>[number] | null>((n, s) => (!n || s.at > n.at ? s : n), null) ?? null;

const when = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const whenOf = (at: string) => when.format(new Date(at));

/**
 * A note's float: its thing, as a link with the name and line it had, then the note, then its comments. When its thing
 * is gone, it says so, with the name it had, and the note stays. A note with no words is not kept.
 */
export function NoteBody({
  note,
  gone,
  onWords,
  onComment,
  onAnchor,
  share,
}: {
  note: NoteDraft;
  gone: boolean;
  onWords: (words: string) => void;
  onComment: (words: string) => void;
  onAnchor: (r: Ref, from: DOMRect) => void;
  /** Only when its thing has a channel. */
  share?: NoteShare | undefined;
}) {
  const id = useId();
  // Row S7a, Nate's ruling of Dec 7: a comment typed and not added is kept for the visit, with the note's float.
  const draft = unsentKey(floatKeyOf(noteRef({ id: note.id, anchor: note.anchor })), "comment");
  const [comment, setCommentNow] = useState(() => unsentOf(draft));
  const setComment = (v: string) => {
    setCommentNow(v);
    keepUnsent(draft, v);
  };
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kept = note.words.trim().length > 0;
  const last = lastShare(note.shared);
  // These words are in the channel already, so there is nothing new to share.
  const sharedNow = !!note.shared?.some((s) => s.words === note.words.trim());
  const shareIt = async () => {
    if (!share || busy) return;
    setBusy(true);
    const no = await share.share();
    setBusy(false);
    setWhy(no);
    if (!no) setAsking(false);
  };
  const add = () => {
    if (!comment.trim()) return;
    onComment(comment.trim());
    setComment("");
  };
  const enter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    add();
  };
  return (
    <div data-note-body="" className="grid gap-3">
      <div className="grid gap-px text-sm">
        {gone ? (
          <p data-note-gone="" className="m-0">
            <Sentences words={`Its thing is gone. It was ${note.anchor.label}.`} />
          </p>
        ) : (
          <p className="m-0">
            On{" "}
            <button type="button" data-note-anchor="" onClick={(e) => onAnchor(note.anchor, e.currentTarget.getBoundingClientRect())} className="wx-btn wx-opens inline p-0 text-left">
              {note.anchor.label}
            </button>
          </p>
        )}
        {note.line ? <p className="m-0 text-xs text-text-2">As it was: {note.line}</p> : null}
      </div>
      <label htmlFor={`${id}-words`} className="grid gap-1 text-xs font-label text-text-2">
        The note
        <textarea
          id={`${id}-words`}
          data-note-words=""
          data-wx-words={`${draft}.note`}
          // A new note starts where you type.
          autoFocus={!kept}
          value={note.words}
          onChange={(e) => onWords(e.target.value)}
          rows={3}
          className="resize-y rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm font-normal text-text"
        />
      </label>
      {kept ? (
        <section aria-label="Comments" className="grid gap-1">
          <h3 className="m-0 text-xs font-label text-text-2">Comments</h3>
          {note.comments.length ? (
            <ul className="m-0 grid list-none gap-1 p-0 text-sm">
              {note.comments.map((c) => (
                <li key={c.at} data-note-comment="" className="grid gap-px">
                  <span className="wrap-anywhere">{c.words}</span>
                  <span className="text-xs text-text-2">{whenOf(c.at)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex gap-2">
            <input
              aria-label="Add a comment"
              data-note-comment-box=""
              data-wx-words={draft}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              onKeyDown={enter}
              placeholder="Add a comment"
              className="min-w-0 flex-1 rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm text-text"
            />
            <Button tone="quiet" edge="end" onClick={add}>
              Comment
            </Button>
          </div>
        </section>
      ) : null}
      {kept && share && !gone ? (
        <section aria-label="Its channel" data-note-share="" className="grid gap-1 text-sm">
          {last ? (
            <p data-note-shared="" className="m-0 flex flex-wrap items-center gap-x-2 text-xs text-text-2">
              {sharedNow ? "Shared in its channel" : "Its earlier words were shared in its channel"}, {whenOf(last.at)}.
              <Button tone="quiet" onClick={() => share.open(last.line)}>
                Open it there
              </Button>
            </p>
          ) : null}
          {sharedNow ? null : asking ? (
            <div data-note-share-ask="" className="grid gap-1">
              <p className="m-0 text-xs text-text-2"><Sentences words={`Whoever can open ${note.anchor.label} will see the note's words, as a line from you. The note stays yours, and only you can open it.`} /></p>
              <div className="flex flex-wrap gap-2">
                <Button tone="primary" disabled={busy} onClick={() => void shareIt()}>
                  Share it
                </Button>
                <Button tone="quiet" onClick={() => setAsking(false)}>
                  Keep it mine
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <Button tone="quiet" edge="start" data-note-share-open="" onClick={() => setAsking(true)}>
                {last ? "Share the new words in its channel" : "Share in its channel"}
              </Button>
            </div>
          )}
          {why ? (
            <p role="status" className="m-0 text-xs text-attn">
              {why}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

/**
 * The Kept list, the side pane's second tab. Every note, newest first, each with its thing's name as it was. A note
 * whose thing is gone says so, and stays until the person removes it.
 */
export function KeptList({ notes, gone, onOpen }: { notes: readonly Annotation[]; gone: (n: Annotation) => boolean; onOpen: (n: Annotation, from: DOMRect) => void }) {
  // Row S28, Nate's note on phone-pin: "On a phone, the Kept tab's empty words do not say right-click. A phone has none."
  const phone = usePhone();
  if (!notes.length) {
    return (
      <p data-kept-empty="" className="m-0 text-sm text-text-2">
        <Sentences words={phone ? "Nothing kept yet. Open a row, and use Add a note at its foot." : "Nothing kept yet. Right-click a row, a card, or a chip, and pick Add a note. Or open it and use Add a note at its foot."} />
      </p>
    );
  }
  return (
    <ul data-kept="" aria-label="Kept" className="m-0 grid list-none gap-px p-0">
      {notes.map((n) => (
        <li key={n.id} className="border-b border-border last:border-b-0">
          <button type="button" data-kept-note={n.id} onClick={(e) => onOpen(n, e.currentTarget.getBoundingClientRect())} className="wx-btn grid w-full gap-px py-2 text-left hover:bg-bg-2">
            <span className="text-sm wrap-anywhere">{gist(n.words)}</span>
            <span className="text-xs text-text-2 wrap-anywhere">
              {gone(n) ? `Its thing is gone. It was ${n.anchor.label}.` : `On ${n.anchor.label}`} · {whenOf(n.at)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Notes on one thing, newest first. */
export const notesOn = (notes: readonly Annotation[], p: Pointer) => notes.filter((n) => keyOf(n.anchor) === keyOf(p)).sort((a, b) => b.at.localeCompare(a.at));
