import { type Actor, Found, findIn, type Hit, type Matched, prepare, type Ref, type Search, wordsOf } from "@wxbase/contracts";
import { Button, cx } from "@wxbase/ui";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

// Find anything, row S27. Built at step 1.16 from Nate's picks on the scoping report, Dec 5: "Build it as proposed",
// "Planning's three, plus Alt Enter to add to the tray", and "Required. An app with nothing to search answers an empty
// list". One box, two halves in one list. What a person kept, and the app's places, are searched here, on the device, at
// once. The app's records come through the seam's search call, a moment after the last key. Doing things stays in the
// dock: a question offers Ask in the dock, which puts the words in the ask box and sends nothing.

/** Something a person kept, as Find lists it: the thing, where it is kept, and a line about it. */
export type Kept = { ref: Ref; where: string; line?: string };
/** A place to go, like Orders. */
/** A place Find goes to. also: hidden words that find it too, never shown, like the Channels place's, row S27. */
export type FindPlace = { id: string; label: string; go: () => void; also?: readonly string[] };

export type FindProps = {
  /** The app's name, for the line that says where Find is looking. */
  app: string;
  /** Who is asking. The app shows only what this person may see. */
  who: Actor;
  kept: readonly Kept[];
  places: readonly FindPlace[];
  /** The app's half, through the seam. */
  search: (ask: Search, signal: AbortSignal) => Promise<Found>;
  /** How much this person uses a thing, kept on the device, row S10. A tie goes to what is used more. */
  use?: (r: Ref) => number;
  /** Opens a thing as a float. `keep` says the box stays up. */
  open: (r: Ref, keep: boolean) => void;
  tray: { has: (r: Ref) => boolean; toggle: (r: Ref) => void };
  /** Puts the words in the ask box. Nothing sends until the person presses Enter there. */
  ask: (words: string) => void;
  /** How many of each kind the app sends at first. */
  per?: number;
  /**
   * Row S7e, Nate's pick on channel-more-ways, Dec 5: Shift Enter opens a result's float on its channel, and closes the
   * box. A thing with no channel opens as Enter opens it. at: a line the app found by its words, row S27, so its channel
   * opens at that line. keep: the box stays up, as Ctrl Enter keeps it.
   */
  talk?: { has: (r: Ref) => boolean; open: (r: Ref, at?: { line: string; keep: boolean }) => void } | undefined;
};

// Whether the box is open. One box for the shell, so the top bar's button and Ctrl K reach the same one.
const box = { open: false, watchers: new Set<() => void>() };
const tell = (open: boolean) => {
  if (box.open === open) return;
  box.open = open;
  for (const w of box.watchers) w();
};
const watch = (w: () => void) => {
  box.watchers.add(w);
  return () => {
    box.watchers.delete(w);
  };
};
/** Opens Find anything. */
export const showFind = () => tell(true);
const hideFind = () => tell(false);

// The words stay for the tab, so Find opens again on the list it showed.
const WORDS = "wx.find.words";
const readWords = () => {
  try {
    return window.sessionStorage.getItem(WORDS) ?? "";
  } catch {
    return "";
  }
};
const keepWords = (w: string) => {
  try {
    window.sessionStorage.setItem(WORDS, w);
  } catch {
    // A browser that keeps nothing still finds.
  }
};

/** The app's half waits this long after the last key. Shorter than every app's own search. */
const WAIT = 120;
/** Past this, the line says Find is still looking. */
const SLOW = 300;
/** Words that start a question, so Find offers the ask box. */
const QUESTION = /^(what|why|how|when|who|whom|whose|which|where|can|could|should|would|is|are|was|were|do|does|did|will|has|have)\b/i;
const asking = (w: string) => /\?\s*$/.test(w) || QUESTION.test(w.trim());

const keyOf = (r: Ref) => `${r.app}/${r.type}/${r.id}`;

/** line: a line someone said, under its channel's record or its thread. It opens its channel at that line. */
type Does = { kind: "open"; ref: Ref } | { kind: "line"; ref: Ref; line: string } | { kind: "go"; go: () => void } | { kind: "ask" };
type Row = { key: string; label: string; line?: string | undefined; marks: readonly Matched[]; tag?: string | undefined; does: Does };
/** stale: the app's answer to earlier words, in view until the answer to these lands. Nothing can act on it. */
type Group = { id: string; words: string; rows: Row[]; more?: { count: number | "many"; kind: string; cursor: string }; stale?: boolean };

/** Words with the stretches that matched marked, as written. */
function Marked({ text, at }: { text: string; at: readonly (readonly [number, number])[] | undefined }) {
  if (!at?.length) return <>{text}</>;
  const parts: ReactNode[] = [];
  let from = 0;
  for (const [a, b] of at) {
    if (a > from) parts.push(text.slice(from, a));
    parts.push(
      <mark key={a} className="rounded-sm bg-bg-2 font-label text-text">
        {text.slice(a, b)}
      </mark>,
    );
    from = b;
  }
  if (from < text.length) parts.push(text.slice(from));
  return <>{parts}</>;
}
const marksIn = (row: Row, where: "label" | "line") => row.marks.find((m) => m.in === where)?.at;

/**
 * One row from the app's answer. A line found by its words, row S27, shows under its channel's record, and is one row
 * of its own however many lines that record's channel holds. A line is not a thing for the tray, so it never says it is
 * in the tray.
 */
const rowOf = (h: Hit, inTray: boolean): Row =>
  h.said !== undefined
    ? { key: `app:${keyOf(h.ref)}#${h.said}`, label: h.ref.label, line: h.line, marks: h.matched, does: { kind: "line", ref: h.ref, line: h.said } }
    : { key: `app:${keyOf(h.ref)}`, label: h.ref.label, line: h.line, marks: h.matched, tag: inTray ? "In the tray" : undefined, does: { kind: "open", ref: h.ref } };

/** The top bar's way in. On a phone too. Its height is the top bar's words, so the top bar never grows, row S19. */
export function FindButton() {
  return (
    // On a phone its width is set, not drawn from its words, so a look's type never moves the top row. Row L2.
    <Button tone="quiet" data-find-open="" aria-keyshortcuts="Control+K" aria-label="Find anything" onClick={showFind} className="h-[calc(var(--wx-text-sm)*var(--wx-leading))] shrink-0 px-2 py-0 max-desk:w-[calc(var(--wx-text-sm)*5)] max-desk:justify-center">
      <span aria-hidden="true">⌕</span>
      {/* Nate's Dec 7 handoff: a phone's top row holds the places, so its door to Find is one word. */}
      <span>
        Find<span className="max-desk:hidden"> anything</span>
      </span>
    </Button>
  );
}

/**
 * The box. A dialog of the browser's own, so it holds focus while open and gives it back when it shuts. Esc closes the
 * box only: a float under it stays.
 */
export function FindAnything(props: FindProps) {
  const open = useSyncExternalStore(watch, () => box.open, () => false);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const listId = useId();
  const [words, setWords] = useState(readWords);
  const [active, setActive] = useState<string | null>(null);
  // The app's answer, for the words it answered. It stays in view while the next one is on its way, so nothing vanishes.
  const [app, setApp] = useState<{ words: string; found: Found | null; state: "idle" | "looking" | "slow" | "broken" }>({ words: "", found: null, state: "idle" });
  // What Show all brought, by kind, for the words it was asked with.
  const [more, setMore] = useState<{ words: string; by: Record<string, { hits: Hit[]; cursor?: string | undefined }> }>({ words: "", by: {} });

  // The latest of what the app passed in, for the ask that runs after the last key.
  const latest = useRef({ search: props.search, who: props.who, per: props.per ?? 5 });
  useEffect(() => {
    latest.current = { search: props.search, who: props.who, per: props.per ?? 5 };
  });

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !(e.key === "k" || e.key === "K")) return;
      e.preventDefault();
      showFind();
      input.current?.focus();
      input.current?.select();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // As the keys page does: when this box shuts its dialog, the browser's late word that it shut is not a person closing it.
  const shutting = useRef(false);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      input.current?.select();
    } else if (!open && d.open) {
      shutting.current = true;
      d.close();
    }
  }, [open]);
  // Esc shuts the box at once, so Ctrl K in the moment after it opens the box again. The late word that it shut is
  // then not a person closing it: by then the box may be open again.
  const closed = () => {
    if (shutting.current) shutting.current = false;
    else if (!dialog.current?.open) hideFind();
  };

  // The app's half: a moment after the last key, and a newer ask aborts the older one, so a late answer never lands last.
  const typed = words.trim().slice(0, 200);
  useEffect(() => {
    if (!open || !wordsOf(typed).length) return;
    const stop = new AbortController();
    const { search, who, per } = latest.current;
    const begin = window.setTimeout(() => {
      setApp((a) => ({ ...a, state: "looking" }));
      search({ words: typed, who, per }, stop.signal)
        .then((answer) => {
          // Row S27: the answer is checked by its contract. One that is not in it is refused, and the line says so.
          if (!stop.signal.aborted) setApp({ words: typed, found: Found.parse(answer), state: "idle" });
        })
        .catch(() => {
          if (!stop.signal.aborted) setApp({ words: typed, found: null, state: "broken" });
        });
    }, WAIT);
    const slow = window.setTimeout(() => setApp((a) => (a.state === "looking" ? { ...a, state: "slow" } : a)), WAIT + SLOW);
    return () => {
      stop.abort();
      window.clearTimeout(begin);
      window.clearTimeout(slow);
    };
  }, [open, typed]);

  const kept = useMemo(() => {
    // One row per thing, however many places keep it.
    const by = new Map<string, { label: string; line?: string; also: string[]; ref: Ref; where: string[] }>();
    for (const k of props.kept) {
      const had = by.get(keyOf(k.ref));
      if (had) {
        had.where.push(k.where);
        // A note pinned to the rail is kept two ways, and only one of them has its words. Keep the line that has them.
        if (!had.line && k.line) had.line = k.line;
      }
      else by.set(keyOf(k.ref), { label: k.ref.label, ...(k.line ? { line: k.line } : {}), also: [], ref: k.ref, where: [k.where] });
    }
    return prepare([...by.values()].map((t) => ({ ...t, also: t.where })));
  }, [props.kept]);
  const places = useMemo(() => prepare(props.places.map((p) => ({ ...p, label: p.label }))), [props.places]);

  const use = props.use;
  const groups: Group[] = [];
  if (wordsOf(typed).length) {
    const mine = findIn(kept, typed, use ? (t) => use(t.ref) : undefined);
    const go = findIn(places, typed);
    // What you kept and the places, the better match first, so a place named exactly beats a kept thing one letter off.
    // A tie goes to what you kept.
    const local: { best: number; group: Group }[] = [];
    if (mine.length)
      local.push({
        best: mine[0]?.match.score ?? 0,
        group: {
          id: "kept",
          words: "What you kept",
          rows: mine.map(({ thing, match }) => ({ key: `kept:${keyOf(thing.ref)}`, label: thing.label, line: thing.line, marks: match.matched, tag: thing.where.join(", "), does: { kind: "open", ref: thing.ref } })),
        },
      });
    if (go.length) local.push({ best: go[0]?.match.score ?? 0, group: { id: "places", words: "Places", rows: go.map(({ thing, match }) => ({ key: `place:${thing.id}`, label: thing.label, marks: match.matched, does: { kind: "go", go: thing.go } })) } });
    for (const l of local.sort((x, y) => y.best - x.best)) groups.push(l.group);
    const found = app.found;
    const stale = app.words !== typed;
    if (found) {
      const extra = more.words === app.words ? more.by : {};
      for (const k of found.kinds) {
        const hits = [...found.hits.filter((h) => h.kind === k.kind), ...(extra[k.kind]?.hits ?? [])];
        const cursor = k.kind in extra ? extra[k.kind]?.cursor : k.cursor;
        groups.push({
          id: `app:${k.kind}`,
          words: k.words,
          rows: hits.map((h) => rowOf(h, props.tray.has(h.ref))),
          ...(cursor ? { more: { count: k.count, kind: k.kind, cursor } } : {}),
          ...(stale ? { stale } : {}),
        });
      }
    }
    if (asking(typed)) groups.push({ id: "ask", words: "Ask", rows: [{ key: "ask", label: `Ask in the dock: ${typed}`, marks: [], does: { kind: "ask" } }] });
  }
  const rows = groups.filter((g) => !g.stale).flatMap((g) => g.rows);
  // The active row is held by what it is, so a late answer to the same words never moves it out from under you.
  const current = rows.find((r) => r.key === active) ?? rows[0] ?? null;

  // New words start again at the first row.
  const change = (next: string) => {
    setWords(next);
    keepWords(next);
    setActive(null);
  };
  const move = (by: number) => {
    if (!rows.length) return;
    const at = current ? rows.indexOf(current) : -1;
    const next = rows[(at + by + rows.length) % rows.length];
    if (next) {
      setActive(next.key);
      document.getElementById(`${listId}-${next.key}`)?.scrollIntoView({ block: "nearest" });
    }
  };
  const run = (row: Row, keep: boolean) => {
    const d = row.does;
    if (d.kind === "open") {
      props.open(d.ref, keep);
      if (!keep) hideFind();
    } else if (d.kind === "line") {
      // Its channel, at that line. Shift Enter does the same: a line's channel is what it opens.
      if (props.talk) props.talk.open(d.ref, { line: d.line, keep });
      else props.open(d.ref, keep);
      if (!keep) hideFind();
    } else if (d.kind === "go") {
      // A place is not a thing to keep beside the box: Ctrl Enter on one is the same as Enter.
      hideFind();
      d.go();
    } else {
      hideFind();
      props.ask(typed);
    }
  };
  const showAll = (g: Group) => {
    const m = g.more;
    if (!m) return;
    const asked = app.words;
    const { search, who } = latest.current;
    void search({ words: asked, who, per: 200, after: { kind: m.kind, cursor: m.cursor } }, new AbortController().signal).then((answer) => {
      const f = Found.parse(answer);
      const k = f.kinds.find((x) => x.kind === m.kind);
      setMore((was) => {
        const by = was.words === asked ? was.by : {};
        const had = by[m.kind]?.hits ?? [];
        return { words: asked, by: { ...by, [m.kind]: { hits: [...had, ...f.hits.filter((h) => h.kind === m.kind)], cursor: k?.cursor } } };
      });
    });
  };

  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      move(e.key === "ArrowDown" ? 1 : -1);
      return;
    }
    if (e.key !== "Enter" || !current) return;
    e.preventDefault();
    if (e.altKey) {
      // Alt Enter: into the tray, and the box stays up. It adds, and never takes out.
      if (current.does.kind === "open" && !props.tray.has(current.does.ref)) props.tray.toggle(current.does.ref);
      return;
    }
    if (e.shiftKey && current.does.kind === "open" && props.talk?.has(current.does.ref)) {
      // Shift Enter: its channel, in its float, and the box closes.
      props.talk.open(current.does.ref);
      hideFind();
      return;
    }
    run(current, e.ctrlKey || e.metaKey);
  };
  // Esc here closes this box only. The float under it stays open.
  const escape = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === "Escape") e.stopPropagation();
  };

  const looking = app.state === "looking" ? `Looking in ${props.app}` : app.state === "slow" ? `Still looking in ${props.app}` : app.state === "broken" ? `${props.app} could not be searched just now.` : null;
  const none = wordsOf(typed).length > 0 && !rows.length && app.state === "idle" && app.words === typed;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-find=""
      onClose={closed}
      onCancel={hideFind}
      onKeyDown={escape}
      // It may sit inside a layer that lets the pointer through, as the floats' does. The box takes the pointer itself.
      className="pointer-events-auto mx-auto mt-[calc(var(--wx-space-7)*2)] mb-auto w-[min(calc(100%-var(--wx-space-4)*2),calc(var(--wx-space-7)*12))] max-h-[min(calc(100%-var(--wx-space-7)*4),calc(var(--wx-space-7)*14))] grid-rows-[auto_auto_minmax(0,1fr)] overflow-hidden rounded-lg border border-border-2 bg-surface p-0 text-text shadow-lifted open:grid backdrop:bg-[color-mix(in_srgb,var(--wx-text)_24%,transparent)]"
    >
      <h2 id={titleId} className="sr-only">
        Find anything
      </h2>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span aria-hidden="true" className="text-text-2">
          ⌕
        </span>
        <input
          ref={input}
          role="combobox"
          aria-label="Find anything"
          aria-haspopup="listbox"
          aria-expanded={rows.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={current ? `${listId}-${current.key}` : undefined}
          data-find-box=""
          value={words}
          onChange={(e) => change(e.target.value)}
          onKeyDown={key}
          placeholder="A record, something said, something you kept, or a place"
          className="min-w-0 flex-1 bg-transparent py-1 text-md text-text outline-none placeholder:text-text-2"
        />
        <button type="button" onClick={hideFind} aria-label="Close" className="wx-btn grid size-6 shrink-0 place-items-center rounded-sm text-text-2 hover:text-text">
          ×
        </button>
      </div>
      <p data-find-status="" aria-live="polite" className={cx("m-0 px-3 text-xs text-text-2", looking || none ? "py-1" : "h-0 overflow-hidden")}>
        {looking ?? (none ? `Nothing found for ${typed}. Typos are forgiven, so try fewer words.` : "")}
      </p>
      <div id={listId} role="listbox" aria-label="What Find found" className="grid content-start gap-2 overflow-y-auto px-2 pb-2">
        {groups.map((g) => (
          <section key={g.id} data-find-group={g.id} data-find-stale={g.stale ? "" : undefined} aria-label={g.words} aria-hidden={g.stale ? true : undefined} className={cx("grid gap-px", g.stale && "pointer-events-none text-text-2")}>
            <header className="flex items-baseline gap-2 px-2 pt-1">
              <h3 className="m-0 min-w-0 flex-1 text-xs font-label text-text-2">{g.words}</h3>
              {g.more && !g.stale ? (
                <>
                  <span data-find-count="" className="font-num text-xs text-text-2">
                    {g.rows.length} of {g.more.count === "many" ? "many" : g.more.count}
                  </span>
                  <button type="button" data-find-more="" onClick={() => showAll(g)} className="wx-btn rounded-sm px-1 text-xs text-text-2 hover:text-text">
                    Show all
                  </button>
                </>
              ) : null}
            </header>
            {g.rows.map((r) => (
              <div
                key={r.key}
                id={`${listId}-${r.key}`}
                role="option"
                aria-selected={r === current}
                data-find-row={r.does.kind}
                onPointerMove={() => setActive(r.key)}
                // The box's own field holds the keys: these rows are for a pointer.
                onClick={(e) => run(r, e.ctrlKey || e.metaKey)}
                className={cx("grid cursor-pointer gap-px rounded-sm px-2 py-1 text-sm", r === current ? "bg-bg-2" : "")}
              >
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    <Marked text={r.label} at={marksIn(r, "label")} />
                  </span>
                  {r.tag ? (
                    <span data-find-tag="" className="shrink-0 text-xs text-text-2">
                      {r.tag}
                    </span>
                  ) : null}
                </span>
                {r.line ? (
                  <span className="text-xs text-text-2 wrap-anywhere">
                    <Marked text={r.line} at={marksIn(r, "line")} />
                  </span>
                ) : null}
              </div>
            ))}
          </section>
        ))}
      </div>
    </dialog>
  );
}
