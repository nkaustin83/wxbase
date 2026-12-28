import { type EntityView, goneSays, isGone, isNote, type Opens, type Pointer, type Ref } from "@wxbase/contracts";
import { Button, cx, FloatFrame, Tag } from "@wxbase/ui";
import { type PointerEvent, type RefObject, type ReactNode, useEffect, useRef, useState } from "react";
import { Edge } from "./edge";
import { EndsTogether } from "./ends-together";
import { NotRead } from "./not-read";
import { NoteMark } from "./notes";
import { usePhone } from "./phone";
import { TalkMark } from "./talk";
import { useFitWidth } from "./fit-width";
import { SectionWords } from "./long";
import { opensRef } from "./opens";
import { recordOpened, RowLeads, RowName, RowOpens, rowKey } from "./outside";
import { Sentences } from "./sentences";
import { FloatGuard } from "./stopped";
import type { RailItem } from "./rail";
import { formActionOf } from "./form";
import { holdsUnsent, nameUnsent, type UnsentPlace, useUnsentVersion } from "./unsent";
import { type Box, drawAt, type FloatEdge, FLOAT_MIN, FLOAT_NARROW, moveTo, openAt, resizeFloat, sheetHeight, type Side, snapAt, snapRect, tallest } from "./geometry";

// Floats and drill. Step 1.10. Row S2: opening anything never leaves the layout. Row S5: every row and every figure
// opens a float, and a row inside a float opens the next one. Row S7a: a float can be pinned.
// A float grows from what was clicked, moves by its header, snaps to a side of the stage, and Esc closes the top one.
// Row S17, Dec 4: it resizes by its edges, with the same drag edge as the columns. Its size is its own until it closes.
// On a phone there are no floats: one bottom sheet, at two heights, and drill happens inside that one sheet.

export { usePhone };

/**
 * w and h are set once a person resizes it. Until then it is as wide as its words need, step 1.103, and as tall as what it
 * holds. moved: a person put it where it is. on: the stage's size when they last moved or sized it, so a smaller stage still
 * shows as much of it, step 2.17.
 * side: it was opened from the side column while the work and the place were traded, row S26, so it is a sheet there.
 * found: Find anything opened it, row S27. On a phone, its sheet's Back goes back to the results.
 * talk: it shows its record's channel, row S7e. line: the line it was opened for, from Needs you. at: the line Find
 * found, shown and marked, row S27.
 */
export type FloatItem = { key: string; ref: Ref; x: number; y: number; z: number; pinned: boolean; snap: Side | null; w?: number; h?: number; moved?: boolean; on?: Box; side?: boolean; found?: boolean; talk?: boolean; line?: string; at?: string };

/** A float without the line Find opened it at. */
const withoutAt = ({ at: _at, ...rest }: FloatItem): FloatItem => rest;

const GAP_STEP = 16;
const keyOf = (r: Pointer) => `${r.app}/${r.type}/${r.id}`;
const kinds: Record<string, string> = { item: "Item", list: "List", person: "Person", note: "Note", top: "The top record", thread: "Thread", "new-thread": "A new thread" };
const kindOf = (r: Pointer) => kinds[r.type] ?? r.type;
const topOf = (fs: readonly FloatItem[]) => fs.reduce<FloatItem | null>((t, f) => (!t || f.z > t.z ? f : t), null);
const nextZ = (fs: readonly FloatItem[]) => fs.reduce((m, f) => Math.max(m, f.z), 0) + 1;

/**
 * Row S7a, Nate's ruling of Dec 7, his pick "Say it, protect my words": a float says what happens to it when something
 * else opens, and the pressed button names what a press will do. The words are the planning room's placeholders, built
 * on its lean until Nate words them, keep-open-lines and keep-open-pressed in the compendium.
 */
export const LASTS = {
  goes: "Closes when you open something else",
  stays: "Stays until you close it",
  words: "Stays while it holds words you have not sent",
} as const;
export const KEEP_OPEN = { off: "Keep open", on: "Stop keeping open" } as const;
/**
 * What the float's line says: kept open, holding words not sent, or neither. Outside the component, row P6. `words` is
 * the unsent store's version: passed in, so a compiler that keeps the line until its inputs change draws it again when
 * a box's words change.
 */
const lastsOf = (item: FloatItem, words: number): string => (item.pinned ? LASTS.stays : words && holdsUnsent(item.key) ? LASTS.words : LASTS.goes);

/**
 * What a float has read. Step 2.11, row S7e: missing is a thing the app says is gone. unread is a read that did not work, like a
 * lost connection, which said the same words before. It says so now, and a press reads it again.
 */
export type FloatView = EntityView | "missing" | "unread";
const unopened = (e: unknown): "missing" | "unread" => (isGone(e) ? "missing" : "unread");
/** What stands where a gone thing would: why it is gone, as the app says it, or the base's own words. */
export const goneLine = (why: string | undefined): string => (why ? `It is gone. ${why}` : "This app cannot open it.");
const viewOf = (v: FloatView | undefined): EntityView | null => (v && typeof v !== "string" ? v : null);

/** What a person did with a float, for their usage. Row S10. */
export type FloatUse = {
  open?: (r: Ref) => void;
  pin?: (r: Ref, pinned: boolean) => void;
  /** Row S22: the float's worded button, Open the full record. It changes the stage, so the app goes to the record's place. */
  full?: (r: Ref) => void;
  /** Row S7a: pin the float's record to the rail. A float itself is kept open, which is another word. */
  rail?: { has: (r: Ref) => boolean; toggle: (r: Ref) => void };
  /** Rows S23 and A15, Nate's pick on Dec 5: a float's record goes in the tray from its foot. */
  tray?: { has: (r: Ref) => boolean; toggle: (r: Ref) => void };
  /** Row S27: Find anything, open again on its results. */
  find?: () => void;
  /**
   * Row S28: notes. A float's foot offers Add a note, beside Pin to the rail and Add to the tray. A note's own float
   * shows the note, not a record, and its foot can remove it.
   */
  notes?: { add: (r: Ref) => void; body: (r: Ref) => ReactNode; remove: (r: Ref) => void };
  /**
   * Row S7e: a record's channel shows in its float first. Nate's answer on Dec 5: its channel, at a float's foot beside
   * Add a note, and in right click. has: whether the app keeps a channel for it. body: the channel, as its float shows it.
   */
  talk?: {
    has: (r: Ref) => boolean;
    body: (r: Ref, line: string | undefined, stacked: boolean, at: string | undefined) => ReactNode;
    /** A float that holds talk only, like a thread or a new thread: no record to read, and no record's buttons at its foot. */
    always?: (r: Ref) => boolean;
  };
};

/** The floats on the stage: which are open, where, in what order, which are pinned, and which are snapped to a side. */
export function useFloats(resolve: (p: Pointer) => Promise<EntityView>, use: FloatUse = {}, initial: readonly FloatItem[] = []) {
  const [floats, setFloats] = useState<FloatItem[]>(() => [...initial]);
  const [views, setViews] = useState<Record<string, FloatView>>({});
  const [aside, setAside] = useState(false);
  // Step 2.22: why each gone one is gone, in the app's words.
  const [whyGone, setWhyGone] = useState<Record<string, string | undefined>>({});
  const [box, setBox] = useState<Box>({ width: 0, height: 0 });
  const [ghost, setGhost] = useState<Side | null>(null);
  // Row S23: what Clear all floats closed, until another float opens or the place changes. Bring them back returns it.
  const [cleared, setCleared] = useState<FloatItem[] | null>(null);
  const layer = useRef<HTMLDivElement | null>(null);
  // Row S26: the side column's own layer, there only while the work and the place are traded.
  const sideLayer = useRef<HTMLDivElement | null>(null);

  // A float reads its record once, however it came: opened, back with its place, or after a reload. A note is the shell's own,
  // row S28, so no app is asked for one. Step 2.11: until then a float that a person opened read its record twice.
  const asked = useRef(new Set<string>());
  // Row S7e: a thread's float, and a new thread's, hold talk only. No app reads them as a record.
  const talkOnly = use.talk?.always;
  useEffect(() => {
    for (const f of floats) {
      if (views[f.key] || asked.current.has(f.key) || isNote(f.ref) || talkOnly?.(f.ref)) continue;
      asked.current.add(f.key);
      void resolve(f.ref)
        .then((v) => setViews((vs) => ({ ...vs, [f.key]: v })))
        .catch((e: unknown) => {
          setViews((vs) => ({ ...vs, [f.key]: unopened(e) }));
          setWhyGone((w) => ({ ...w, [f.key]: goneSays(e) }));
        });
    }
  }, [floats, views, resolve, talkOnly]);

  // Step 1.31: each float says what it is, opened, brought back by a reload, or back with its place, so where its words
  // wait can be named in the rail and opened again.
  useEffect(() => {
    for (const f of floats) nameUnsent(f.key, f.ref);
  }, [floats]);

  // Esc closes the top float. It never cancels a run. From the planning doc's keys. An Esc that something over the
  // floats used, like the menu, is that thing's alone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // Step 2.25: a sheet that stepped aside for the work is not on the screen, so Esc is not for it.
      if (document.querySelector("[data-sheet][data-aside]")) return;
      setFloats((fs) => {
        const t = topOf(fs);
        return t ? fs.filter((f) => f.key !== t.key) : fs;
      });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /**
   * Opens what a row or a figure names. From outside the floats, it takes the place of every float not kept open.
   * From inside a float, it opens beside it and keeps it. On a phone, inside means inside the one sheet.
   * Row S7a, Nate's ruling of Dec 7: "A float that holds words I have not sent is never replaced". On a phone, the same
   * for a sheet: it stays under the new one, and Back goes to it.
   */
  const open = (ref: Ref, from?: DOMRect, inside?: string, found = false, talk?: { line?: string | undefined; at?: string | undefined }) => {
    const key = keyOf(ref);
    use.open?.(ref);
    setCleared(null);
    setAside(false);
    const at = layer.current?.getBoundingClientRect();
    const sideAt = sideLayer.current?.getBoundingClientRect();
    const fromSide = !!(from && sideAt && from.left >= sideAt.left && from.right <= sideAt.right && from.top >= sideAt.top && from.bottom <= sideAt.bottom);
    setFloats((fs) => {
      const z = nextZ(fs);
      const parent = inside ? fs.find((f) => f.key === inside) : undefined;
      // Row S26: opened from the side column, or from a sheet there, it is a sheet there too.
      const side = parent ? !!parent.side : fromSide;
      const showing = talk ? { talk: true, ...(talk.line ? { line: talk.line } : {}), ...(talk.at ? { at: talk.at } : {}) } : {};
      // Opened on its channel again, it marks only the line it was opened at this time, if any.
      if (fs.some((f) => f.key === key)) return fs.map((f) => (f.key === key ? { ...(talk ? withoutAt(f) : f), z, side, ...showing } : f));
      const kept = parent ? fs : fs.filter((f) => f.pinned || holdsUnsent(f.key));
      const size = at ? { width: at.width, height: at.height } : box;
      const near = from && at ? { left: from.left - at.left, bottom: from.bottom - at.top } : undefined;
      const { x, y } = openAt(size, near, parent);
      return [...kept, { key, ref, x, y, z, pinned: false, snap: null, ...(side ? { side } : {}), ...(found ? { found } : {}), ...showing }];
    });
    // One that was gone, or could not be read, is read again when a person opens it again.
    if (typeof views[key] === "string") readAgain(key);
  };
  /** Step 2.11: reads a float's thing again, after a read that did not work. */
  const readAgain = (key: string) => {
    asked.current.delete(key);
    setViews((vs) => Object.fromEntries(Object.entries(vs).filter(([k]) => k !== key)));
  };
  return {
    floats,
    /** Step 2.25: a phone's sheet is out of the way while The work is open. What a person opens or calls up next is in front. */
    aside,
    stepAside: setAside,
    views,
    whyGone,
    box,
    ghost,
    top: topOf(floats),
    /** Row S23: whether Bring them back is offered, right after Clear all floats. */
    cleared: cleared !== null,
    /** The layer's own size, watched, so a snapped float fills its half and no float runs under the stage's edge. */
    setLayer(el: HTMLDivElement | null) {
      layer.current = el;
      if (!el) return;
      // Only a real change in size sets the box. A new box every time would render again, watch again, and never stop.
      const watch = new ResizeObserver(() => {
        const width = el.clientWidth;
        const height = el.clientHeight;
        setBox((b) => (b.width === width && b.height === height ? b : { width, height }));
      });
      watch.observe(el);
      return () => watch.disconnect();
    },
    /** Row S26: the side column's layer, while traded. What opens from inside it is a sheet there. */
    setSideLayer(el: HTMLDivElement | null) {
      sideLayer.current = el;
    },
    open,
    readAgain,
    close(key: string) {
      setFloats((fs) => fs.filter((f) => f.key !== key));
    },
    /**
     * Row S27: what Find anything opens. With the box kept up, it opens beside what Find opened before and keeps it, so
     * one query builds a working set. On a phone, beside means inside the one sheet. at: a line Find found by its words,
     * so the float opens on its channel at that line.
     */
    openFound(ref: Ref, keep: boolean, at?: string) {
      open(ref, undefined, keep ? topOf(floats)?.key : undefined, true, at ? { at } : undefined);
    },
    /** Row S27: Find anything, open again on its results. */
    findAgain: use.find,
    /** Row S7e: a record's channel. */
    talk: use.talk,
    /**
     * Row S7e: opens a record's float on its channel. With a line, from Needs you, the box replies to it. With at, it
     * opens at that line and marks it, as Find does, row S27, and as a shared note's Open it there does, row S28.
     */
    openTalk(ref: Ref, from?: DOMRect, line?: string, at?: string) {
      open(ref, from, undefined, false, { line, at });
    },
    /** Row S7e: a float shows its record's channel, or its record again. */
    showTalk(key: string, on: boolean) {
      // Step 1.103: what it shows next may be wider, so it is placed on the stage again.
      setFloats((fs) => fs.map((f) => (f.key === key ? (on ? { ...f, talk: true, moved: false } : (({ talk: _t, line: _l, at: _a, ...rest }) => ({ ...rest, moved: false }))(f)) : f)));
    },
    /** Row S28: notes. */
    notes: use.notes,
    /** Row S22: the record becomes the stage. Its float stays with the place it was opened in, as that place was left. */
    openFull: use.full
      ? (key: string) => {
          const f = floats.find((x) => x.key === key);
          if (f) use.full?.(f.ref);
        }
      : undefined,
    /** Row S7a: the app's rail, so a float can pin its record there. */
    rail: use.rail,
    /** The app's tray, so a float can put its record there. */
    tray: use.tray,
    /** Row S22: a record to the stage, by the record, for right click on what names one. Row S23. */
    full: use.full,
    /**
     * Row S23, Nate on Dec 5: "All of them, kept open or not." "The risk is wiping floats you kept on purpose, so make
     * the mistake cheap." So what it closed is held, and Bring them back returns it until another float opens.
     */
    clearAll() {
      if (!floats.length) return;
      setCleared(floats);
      setFloats([]);
    },
    bringBack() {
      if (!cleared) return;
      setAside(false);
      setFloats(cleared);
      setCleared(null);
    },
    /** Row S20: the floats as they are, so a place can be left as it was. */
    snapshot(): FloatItem[] {
      return floats;
    },
    /** Row S20: a place's floats, back as they were left. Each one's record is read below if it is not at hand. */
    restore(list: readonly FloatItem[]) {
      setFloats([...list]);
      setCleared(null);
    },
    front(key: string) {
      setAside(false);
      setFloats((fs) => (topOf(fs)?.key === key ? fs : fs.map((f) => (f.key === key ? { ...f, z: nextZ(fs) } : f))));
    },
    pin(key: string) {
      const f = floats.find((x) => x.key === key);
      if (f) use.pin?.(f.ref, !f.pinned);
      setFloats((fs) => fs.map((x) => (x.key === key ? { ...x, pinned: !x.pinned } : x)));
    },
    /** Moves a float. A snapped one that is moved comes off its side. */
    move(key: string, x: number, y: number) {
      const to = moveTo(x, y, box);
      setFloats((fs) => fs.map((f) => (f.key === key ? { ...f, ...to, moved: true, on: box, snap: null } : f)));
    },
    /** Resizes a float by one edge. `from` is its box when the drag began. A snapped one comes off its side. Row S17. */
    resize(key: string, from: { x: number; y: number; w: number; h: number }, edge: FloatEdge, asked: number) {
      const r = resizeFloat(from, edge, asked, box);
      setFloats((fs) => fs.map((f) => (f.key === key ? { ...f, x: r.x, y: r.y, ...(edge === "bottom" ? { h: r.h } : { w: r.w }), on: box, snap: null } : f)));
    },
    /** Snaps a float to a side. With null, it floats again. */
    snap(key: string, side: Side | null) {
      setFloats((fs) => fs.map((f) => (f.key === key ? { ...f, snap: side } : f)));
    },
    /** While a float is dragged: the side it would snap to if it were let go now. x is the pointer's, on the page. */
    aim(clientX: number | null) {
      const at = layer.current?.getBoundingClientRect();
      setGhost(clientX === null || !at ? null : snapAt(clientX - at.left, box));
    },
  };
}

export type Floats = ReturnType<typeof useFloats>;

/** The marks beside a row that opens a record: its channel's, when the row names its thing by its name, and its note's. */
function RowMarks({ label, opens }: { label: string; opens: Opens }) {
  const of = recordOpened(opens);
  if (!of) return null;
  return (
    <>
      {label === of.label ? <TalkMark of={of} className="mr-2" /> : null}
      <NoteMark of={of} />
    </>
  );
}

/** One view's body: where it is, its badges, sections of rows that open the next float, and where it came from. */
export function EntityBody({ view, onOpen }: { view: EntityView; onOpen: (r: Ref, from: DOMRect) => void }) {
  return (
    <div className="grid gap-3">
      {view.crumb.length ? (
        <nav aria-label="Where this is" className="flex flex-wrap gap-1 font-num text-xs text-text-2">
          {/* Step 2.33: a slash parts them, as on the record's own page. */}
          {view.crumb.map((c, i) => (
            <span key={keyOf(c)} className="flex max-w-full min-w-0 gap-1">
              {i ? <span aria-hidden="true">/</span> : null}
              <button type="button" ref={opensRef(c)} onClick={(e) => onOpen(c, e.currentTarget.getBoundingClientRect())} className="wx-btn wx-opens min-w-0 text-left hover:text-text">
                {c.label}
              </button>
            </span>
          ))}
        </nav>
      ) : null}
      {view.says ? <p data-record-says="" className="m-0 text-text-2 wrap-anywhere"><Sentences words={view.says} /></p> : null}
      {view.badges.length ? (
        <div className="flex flex-wrap gap-2">
          {view.badges.map((b) => (
            <Tag key={b.label} tone={b.tone ?? "plain"}>
              {b.label}
            </Tag>
          ))}
        </div>
      ) : null}
      {/* Step 1.103, row S17: a name takes what it needs and its value the rest. They had half each, so a long one broke beside
          empty room. The last column is a speech mark's. Step 2.15: the sections share the columns, so their values line up. */}
      {view.sections.length ? (
      <div className="grid grid-cols-[minmax(0,max-content)_minmax(0,max-content)_minmax(0,1fr)_auto] gap-y-3">
      {view.sections.map((s, i) => (
        <section key={s.label ?? i} aria-label={s.label ?? view.title} className="col-span-full grid grid-cols-subgrid gap-y-1">
          {s.label ? <h3 className="col-span-full m-0 text-xs font-label text-text-2">{s.label}</h3> : null}
          <SectionWords of={s} />
          <ul className="col-span-full m-0 grid list-none grid-cols-subgrid p-0">
            {s.rows.map((r) => (
              <li key={rowKey(r)} className="relative col-span-full grid grid-cols-subgrid items-center border-b border-border last:border-b-0">
                <RowOpens opens={r.opens} says={`${r.label}: ${r.value}`} onOpen={onOpen} className="col-span-3 grid grid-cols-subgrid py-1 hover:bg-bg-2">
                  <RowName label={r.label} line={r.line} className="pr-4 wrap-anywhere" />
                  <span className="text-text-2 wrap-anywhere"><Sentences words={r.value} /><RowLeads opens={r.opens} /></span>
                </RowOpens>
                {/* Row S7e: the speech mark sits beside the row's own button, on a row that names its thing by its name. */}
                <RowMarks label={r.label} opens={r.opens} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      </div>
      ) : null}
      <p className="m-0 text-xs text-text-2">From: {view.evidence.map((e) => e.source).join(", ")}</p>
    </div>
  );
}

/**
 * What a float's crumb says it is. A record on its channel says so. A thread is talk only, so it is a thread. Outside the
 * component, so both compilers leave it as written, row P6.
 */
/**
 * Row S7e, Nate's answer on Dec 6: a gone record's float keeps "Nothing that needs the record. Its channel shows, read
 * only, with Keep open, Snap, and Close". A record the app cannot read shows its channel, if it has one, and no foot.
 */
const onTalk = (f: Floats, item: FloatItem, view: FloatView | undefined) => !!f.talk && (!!item.talk || !!f.talk.always?.(item.ref) || (view === "missing" && f.talk.has(item.ref)));
const footless = (f: Floats, item: FloatItem, view: FloatView | undefined) => !!f.talk?.always?.(item.ref) || (view === "missing" && !isNote(item.ref));
const crumbOf = (f: Floats, item: FloatItem, view: FloatView | undefined) => (onTalk(f, item, view) && !f.talk?.always?.(item.ref) ? `${kindOf(item.ref)}, its channel` : kindOf(item.ref));

/** What a float shows, so it knows when to read its width again. Step 1.103. */
const showingOf = (f: Floats, item: FloatItem, view: FloatView | undefined) => (isNote(item.ref) ? "note" : onTalk(f, item, view) ? "talk" : typeof view === "string" ? view : view ? "record" : "opening");

function Body({ view, f, inside, of, item, stacked }: { view: FloatView | undefined; f: Floats; inside: string; of: Ref; item: FloatItem; stacked: boolean }) {
  // Row S28: a note's float shows the note.
  if (isNote(of) && f.notes) return <>{f.notes.body(of)}</>;
  // Row S7e: a float on its channel shows the channel. So does a gone record's.
  if (onTalk(f, item, view) && f.talk) return <>{f.talk.body(of, item.line, stacked, item.at)}</>;
  // Step 2.22: the app's own reason, when it gave one.
  if (view === "missing") return <p className="m-0 text-text-2"><Sentences words={goneLine(f.whyGone[item.key])} /></p>;
  if (view === "unread") return <NotRead says="It could not be read." again={() => f.readAgain(item.key)} />;
  if (!view) return <p className="m-0 text-text-2">Opening.</p>;
  return <EntityBody view={view} onOpen={(r, from) => f.open(r, from, inside)} />;
}

/**
 * Step 1.103, row S17: until a person sizes it, a float is as wide as its words need. Step 2.17: whoever sized it, it is drawn
 * where the stage has room for it. A hook of its own, so what is drawn is never the item itself, and both compilers leave
 * FloatWindow as written, row P6.
 */
function useDrawn(box: RefObject<HTMLDivElement | null>, f: Floats, item: FloatItem, view: FloatView | undefined): { x: number; y: number; w: number } {
  const fit = useFitWidth(box, showingOf(f, item, view), onTalk(f, item, view) ? "talk" : "words");
  return drawAt(item, item.w ?? fit ?? FLOAT_MIN.w, f.box);
}

function FloatWindow({ item, view, f }: { item: FloatItem; view: FloatView | undefined; f: Floats }) {
  // Its line says whether it holds words not sent, so it draws again when any box's words change.
  const words = useUnsentVersion();
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const snapped = item.snap ? snapRect(item.snap, f.box) : null;
  // Its box when an edge is first pressed is read from the page, since a float nobody sized sizes itself.
  const box = useRef<HTMLDivElement>(null);
  const drawn = useDrawn(box, f, item, view);
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    // No text selection. Selected text, pressed and moved, starts the browser's own drag, which cancels this one.
    e.preventDefault();
    drag.current = { px: e.clientX, py: e.clientY, x: snapped ? snapped.x : drawn.x, y: snapped ? snapped.y : drawn.y };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // A pointer that is already gone cannot be held. The drag still works while it stays over the header.
    }
  };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    f.move(item.key, d.x + e.clientX - d.px, d.y + e.clientY - d.py);
    f.aim(e.clientX);
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    const side = f.ghost;
    f.aim(null);
    if (side) f.snap(item.key, side);
  };
  const place = snapped
    ? { left: snapped.x, top: snapped.y, width: snapped.w, height: snapped.h, zIndex: item.z }
    : { left: drawn.x, top: drawn.y, width: drawn.w, height: item.h, maxHeight: f.box.height ? tallest(drawn.y, f.box) : undefined, zIndex: item.z };
  const start = useRef({ x: drawn.x, y: drawn.y, w: 0, h: 0 });
  const measure = (edge: FloatEdge) => {
    const el = box.current;
    start.current = { x: drawn.x, y: drawn.y, w: el ? el.offsetWidth : FLOAT_MIN.w, h: el ? el.offsetHeight : FLOAT_MIN.h };
    return edge === "bottom" ? start.current.h : start.current.w;
  };
  const edge = (side: FloatEdge) => (
    <Edge
      kind={side}
      label={side === "bottom" ? "The float's height" : side === "left" ? "The float's width, from its left side" : "The float's width"}
      axis={side === "bottom" ? "y" : "x"}
      sign={side === "left" ? -1 : 1}
      from={() => measure(side)}
      onDrag={(n) => f.resize(item.key, start.current, side, n)}
      onDrop={(n) => f.resize(item.key, start.current, side, n)}
      onStep={(dir) => {
        const now = measure(side);
        f.resize(item.key, start.current, side, now + dir * GAP_STEP);
      }}
    />
  );
  return (
    <div
      data-float={item.key}
      data-pinned={item.pinned ? "" : undefined}
      data-snapped={item.snap ?? undefined}
      onPointerDownCapture={() => f.front(item.key)}
      ref={box}
      style={place}
      className="wx-fits pointer-events-auto absolute flex"
    >
      <FloatFrame
        crumb={crumbOf(f, item, view)}
        title={viewOf(view)?.title ?? item.ref.label}
        lasts={lastsOf(item, words)}
        narrow={(snapped?.w ?? drawn.w) < FLOAT_NARROW}
        onClose={() => f.close(item.key)}
        drag={{ onPointerDown, onPointerMove, onPointerUp }}
        footer={footless(f, item, view) ? undefined : <Foot f={f} item={item} />}
        className="w-full"
        controls={
          <>
            {/* Row S7a, Nate on Dec 5: "Pin to the rail, and Keep open." A float is kept open. A record is pinned to the rail.
                His ruling of Dec 7: "The pressed button names what a press will do, as Unpin from the rail and Take out
                of the tray do. Kept open names a state." So its words change, as theirs do, and it is not a toggle. */}
            <Button tone="quiet" data-keep-open={item.pinned ? "on" : "off"} data-or={item.pinned ? KEEP_OPEN.off : KEEP_OPEN.on} onClick={() => f.pin(item.key)}>
              {item.pinned ? KEEP_OPEN.on : KEEP_OPEN.off}
            </Button>
            <Button tone="quiet" aria-label={item.snap ? "Float it" : "Snap it to the right side"} data-or={item.snap ? "Snap" : "Float it"} onClick={() => f.snap(item.key, item.snap ? null : "right")}>
              {item.snap ? "Float it" : "Snap"}
            </Button>
          </>
        }
      >
        {/* Step 1.45, row S14: each float has its own boundary, in a mount. Its way back closes it. */}
        <FloatGuard close={() => f.close(item.key)}>
          <Body view={view} f={f} inside={item.key} of={item.ref} item={item} stacked={false} />
        </FloatGuard>
      </FloatFrame>
      {/* Row S28: a record with a note wears the folded corner here too. */}
      <NoteMark of={item.ref} />
      {snapped ? null : (
        <>
          {edge("left")}
          {edge("right")}
          {edge("bottom")}
          <span aria-hidden="true" className="wx-float-corner" />
        </>
      )}
    </div>
  );
}

/**
 * A float's foot: Pin to the rail, row S7a, Add to the tray beside it, rows S23 and A15, and Open the full record, row
 * S22. Worded, and never inside a sentence. Each one's words are what it does now.
 */
function Foot({ f, item }: { f: Floats; item: FloatItem }) {
  // Row R7, Nate's pick of Dec 7: "Build it now, kept on the device". A phone's sheet pins as a float does.
  // Row S28, his answer on note-remove: "A second press, as a line's Remove asks". Kept by the float it was pressed on.
  const [removing, setRemoving] = useState<string | null>(null);
  if (!f.rail && !f.tray && !f.openFull) return null;
  const note = isNote(item.ref);
  const talks = !note && !!f.talk?.has(item.ref);
  if (f.notes && note && removing === item.key) {
    return (
      <>
        <span className="self-center text-xs text-text-2">Remove the note?</span>
        <Button tone="quiet" data-note-remove="" onClick={() => f.notes?.remove(item.ref)}>
          Remove it
        </Button>
        <Button tone="quiet" data-note-keep="" onClick={() => setRemoving(null)}>
          Keep it
        </Button>
      </>
    );
  }
  return (
    // Step 1.95, row S16: a narrow float gives these two or three lines, and each line starts where the float's words start.
    <div className="wx-hang flex min-w-0 flex-1 flex-wrap gap-2">
      <EndsTogether
        rest={[
          f.rail ? (
            <Button key="rail" tone="quiet" data-pin-toggle="" data-or={f.rail.has(item.ref) ? "Pin to the rail" : "Unpin from the rail"} onClick={() => f.rail?.toggle(item.ref)}>
              {f.rail.has(item.ref) ? "Unpin from the rail" : "Pin to the rail"}
            </Button>
          ) : null,
          f.tray ? (
            <Button key="tray" tone="quiet" data-float-tray="" data-or={f.tray.has(item.ref) ? "Add to the tray" : "Take out of the tray"} onClick={() => f.tray?.toggle(item.ref)}>
              {f.tray.has(item.ref) ? "Take out of the tray" : "Add to the tray"}
            </Button>
          ) : null,
          // Row S28, Nate's answer on Dec 5: "A float's foot: Add a note, beside Pin to the rail and Add to the tray"
          f.notes && !note ? (
            <Button key="note" tone="quiet" data-note-add="" onClick={() => f.notes?.add(item.ref)}>
              Add a note
            </Button>
          ) : null,
          // Row S7e, Nate's answer on Dec 5: its channel, at a float's foot beside Add a note, and in right click.
          talks ? (
            <Button key="talk" tone="quiet" data-talk-toggle="" data-or={item.talk ? "Open its channel" : "Back to the record"} onClick={() => f.showTalk(item.key, !item.talk)}>
              {item.talk ? "Back to the record" : "Open its channel"}
            </Button>
          ) : null,
        ]}
        end={
          f.notes && note ? (
            <Button tone="quiet" edge="end" data-note-ask-remove="" className="ml-auto" onClick={() => setRemoving(item.key)}>
              Remove the note
            </Button>
          ) : f.openFull && !note ? (
            <Button tone="plain" data-open-full="" className="ml-auto" onClick={() => f.openFull?.(item.key)}>
              Open the full record
            </Button>
          ) : null
        }
      />
    </div>
  );
}

/**
 * The rail's Current work, for the floats: each open float, then Clear all floats. Right after, the same spot offers
 * Bring them back, until another float opens. Row S23: the menu's one new action has this second home, so it never
 * lives only in the menu.
 */
export function floatsInRail(f: Floats, phone = false): RailItem[] {
  const items: RailItem[] = f.floats.map((fl) => ({ id: fl.key, label: fl.ref.label, glyph: "□", onSelect: () => f.front(fl.key) }));
  if (f.cleared) items.push({ id: "bring-back", label: "Bring them back", glyph: "↺", onSelect: f.bringBack });
  else if (f.floats.length) items.push({ id: "clear-floats", label: clearAllWords(phone), glyph: "×", onSelect: f.clearAll });
  return items;
}

/**
 * Step 1.31, Nate's answer on unsent-new-tab: "Each place is a row. A press opens it with my words in its box." A float
 * opens on its channel when the words wait in the channel's box. His answers on unsent-rail-words and unsent-rail-rows:
 * a row is by its name only, since the rail is always on screen. What is open has no row: an open float is under Current
 * work, and the ask box, which is no float and has no name, shows its own words. A place this page cannot name, from
 * before step 1.31, shows once its float is opened again. The app may name a place better than its float's title, as a
 * new thread by what it is about.
 */
export function unsentInRail(places: readonly UnsentPlace[], f: Floats, name: (ref: Ref) => string = (r) => r.label): RailItem[] {
  return places.flatMap((p): RailItem[] => {
    const ref = p.ref;
    // Step 2.22: a form's words are on a card or a record's page, not in a float.
    if (!ref || formActionOf(p) !== null || f.floats.some((fl) => fl.key === p.key)) return [];
    return [{ id: `unsent-${p.key}`, glyph: "✎", label: name(ref), onSelect: () => (p.boxes.includes("talk") ? f.openTalk(ref) : f.open(ref)) }];
  });
}

/**
 * Step 1.30, Nate's answer on phone-clear-words: "Clear all sheets on a phone, Clear all floats on a desktop". A phone's
 * floats are sheets, so the rail and the menu say so.
 */
export const clearAllWords = (phone: boolean): string => (phone ? "Clear all sheets" : "Clear all floats");

/**
 * The one sheet a phone gets instead of floats. Two heights, and drill inside it with Back. Row S26: the side column
 * gets one too while traded, for what was opened there.
 */
function Sheet({ f, items }: { f: Floats; items: readonly FloatItem[] }) {
  // A channel opens tall: its box stays at the foot, and a short sheet leaves no room above it for a line. Taller and
  // Shorter are the person's pick for what is on top, until something else is.
  // Step 2.25, row S17, his pick on narrow-sheet: it is as tall as what it holds, up to the short height, and its top edge drags.
  const [pick, setPick] = useState<{ key: string; tall: boolean; h?: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const words = useUnsentVersion();
  const item = topOf(items);
  if (!item) return null;
  const view = f.views[item.key];
  const tall = pick?.key === item.key ? pick.tall : onTalk(f, item, view);
  const h = pick?.key === item.key ? pick.h : undefined;
  const setTall = (next: boolean) => setPick({ key: item.key, tall: next });
  // A tall one stops a little short of the top, so its edge stays where a finger can take it.
  const room = () => (box.current?.parentElement?.clientHeight ?? 0) - GAP_STEP;
  const now = () => box.current?.offsetHeight ?? FLOAT_MIN.h;
  // Dragged to the top, it is the tall sheet, so its button says Shorter.
  const size = (asked: number) => setPick(asked >= room() ? { key: item.key, tall: true } : { key: item.key, tall: false, h: sheetHeight(asked, room()) });
  const deeper = items.length > 1;
  return (
    <div
      ref={box}
      data-sheet={tall ? "tall" : h === undefined ? "short" : "sized"}
      data-aside={f.aside ? "" : undefined}
      style={h === undefined ? undefined : { height: h }}
      // The work steps in front, and the sheet waits as it was. Closing the work brings it back.
      className={cx("pointer-events-auto absolute inset-x-0 bottom-0", f.aside ? "hidden" : "flex", tall ? "h-[calc(100%-var(--wx-space-4))]" : h === undefined ? "max-h-[60%]" : "max-h-[calc(100%-var(--wx-space-4))]")}
    >
      <Edge kind="sheet" label="The sheet's height" axis="y" sign={-1} grip from={now} onDrag={size} onDrop={size} onStep={(dir) => size(now() + dir * GAP_STEP)} onEnd={(end) => size(end === "min" ? 0 : room())} onReset={() => setTall(false)} />
      <NoteMark of={item.ref} />
      <FloatFrame
        crumb={crumbOf(f, item, view)}
        title={viewOf(view)?.title ?? item.ref.label}
        lasts={lastsOf(item, words)}
        onClose={() => items.forEach((x) => f.close(x.key))}
        className="w-full rounded-b-none"
        footer={footless(f, item, view) ? undefined : <Foot f={f} item={item} />}
        controls={
          <>
            {deeper ? (
              <Button tone="quiet" aria-label="Back up one" onClick={() => f.close(item.key)}>
                Back
              </Button>
            ) : item.found && f.findAgain ? (
              // Row S27: opened from Find anything, the sheet's Back goes back to the results.
              <Button
                tone="quiet"
                aria-label="Back to the results"
                onClick={() => {
                  items.forEach((x) => f.close(x.key));
                  f.findAgain?.();
                }}
              >
                Back
              </Button>
            ) : null}
            <Button tone="quiet" aria-pressed={tall} aria-label={tall ? "Make it shorter" : "Make it taller"} onClick={() => setTall(!tall)}>
              {tall ? "Shorter" : "Taller"}
            </Button>
          </>
        }
      >
        <FloatGuard close={() => f.close(item.key)}>
          <Body view={view} f={f} inside={item.key} of={item.ref} item={item} stacked />
        </FloatGuard>
      </FloatFrame>
    </div>
  );
}

/**
 * Every float, over the stage. Opening one moves nothing on the page. On a phone, the one sheet.
 * Row S26: while the work and the place are traded, the floats sit over the wide column, and the side column has its
 * own layer, with a sheet for what was opened there. `traded` says which: the main layer leaves those to the side's.
 */
export function FloatLayer({ f, traded = false, side = false }: { f: Floats; traded?: boolean; side?: boolean }) {
  const phone = usePhone();
  const ghost = f.ghost ? snapRect(f.ghost, f.box) : null;
  if (side) {
    return (
      <div ref={(el) => f.setSideLayer(el)} data-float-layer="side" className="absolute inset-0 isolate">
        <Sheet f={f} items={f.floats.filter((x) => x.side)} />
      </div>
    );
  }
  const here = traded ? f.floats.filter((x) => !x.side) : f.floats;
  return (
    <div ref={(el) => f.setLayer(el)} data-float-layer="" className="absolute inset-0 isolate">
      {phone ? <Sheet f={f} items={f.floats} /> : here.map((item) => <FloatWindow key={item.key} item={item} view={f.views[item.key]} f={f} />)}
      {ghost && !phone ? (
        <div
          data-snap-ghost={f.ghost}
          aria-hidden="true"
          style={{ left: ghost.x, top: ghost.y, width: ghost.w, height: ghost.h }}
          className="pointer-events-none absolute z-0 rounded-lg border-2 border-dashed border-border-2 bg-bg-2"
        />
      ) : null}
    </div>
  );
}
