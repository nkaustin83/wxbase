// Step 2.20, rows S5, S20 and J4: a long list as the page holds it. It reads one page at a time, keeps what a person ticked, and when
// the app says the list changed it reads again and moves no row: it says what is new, with a press that shows it. Planning's change C1.
// This is all of its rules, with no React in it. long-list.tsx draws it.
import { type Asking, type Count, type EntityView, ListRow, ListSet, type Opens, type Pointer, type Ref, type Result, RowsPage, type Sentence } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";
import { partsOf, sameSet } from "./list-set";

/** How many rows a page is, and the most the page asks for at once. */
export const PER = 50;
const MOST = 500;
/** How many rows may be ticked at once. */
export const MOST_TICKED = 200;
/** A read with no answer for this long is given up. */
const GIVEN_UP_MS = 20_000;

/** A run of rows: the whole list, or one group of it. */
export type Stretch = { rows: readonly ListRow[]; next: string | undefined; count: Count; state: "here" | "reading" | "failed" };
/** What a change brought that is not on the screen yet: new rows, rows that left, and an order that is not the same. */
export type News = { added: number; gone: number; groups: number; moved: boolean };
/** How far a person had read: how many rows, and how many of each open group. */
type Reach = { shown: number; parts: Readonly<Record<string, number>> };
/** A list as it was left, so its place comes back so, through a reload too: its set, how far it was read, and what was ticked. */
export type KeptRows = Reach & { set?: ListSet | undefined; scroll: number; ticked: readonly ListRow[] };
/** Reads one back. What is not one is left out. */
export function keptRows(v: unknown): KeptRows | undefined {
  if (!v || typeof v !== "object") return undefined;
  const k = v as { set?: unknown; shown?: unknown; parts?: unknown; scroll?: unknown; ticked?: unknown };
  const set = ListSet.safeParse(k.set);
  const parts = k.parts && typeof k.parts === "object" ? Object.entries(k.parts).filter((p): p is [string, number] => typeof p[1] === "number") : [];
  return {
    ...(set.success ? { set: set.data } : {}),
    shown: typeof k.shown === "number" ? k.shown : 0,
    parts: Object.fromEntries(parts),
    scroll: typeof k.scroll === "number" ? k.scroll : 0,
    ticked: (Array.isArray(k.ticked) ? k.ticked : []).flatMap((r) => {
      const row = ListRow.safeParse(r);
      return row.success && isRef(row.data.opens) ? [row.data] : [];
    }),
  };
}

export type ListNow = {
  /** The list this is about, so a place never shows another list's rows. */
  of: string;
  asked: ListSet | undefined;
  /** The app's last answer, for what it offers and what it used. */
  page: RowsPage | null;
  whole: Stretch | null;
  parts: Readonly<Record<string, Stretch>>;
  open: readonly string[];
  /** A new set is out. What is on the screen is of the set before. */
  busy: boolean;
  failed: boolean;
  /** Read by the app's rows call. A list read whole, through resolve, has no filters and no pages. */
  long: boolean;
  /** Rows on the screen that are no longer in the list. */
  gone: ReadonlySet<string>;
  news: News | null;
  ticked: ReadonlyMap<string, ListRow>;
  /** What the last act on ticked rows did, until a person ticks again. */
  did: { says: Sentence; part: boolean } | null;
};
export const NO_LIST: ListNow = { of: "", asked: undefined, page: null, whole: null, parts: {}, open: [], busy: false, failed: false, long: false, gone: new Set(), news: null, ticked: new Map(), did: null };

export const listKey = (p: Pointer): string => `${p.app}/${p.type}/${p.id}`;
export const isRef = (o: Opens): o is Ref => !("address" in o);
/** What a row opens, as a key. */
export const opensKey = (o: Opens): string => (isRef(o) ? listKey(o) : o.address);

/** A list read whole, through resolve, as a page of rows. Its rows may have no ids, so two that open one thing are told apart. */
export function wholeAsPage(view: EntityView): RowsPage {
  const seen = new Map<string, number>();
  const rows = (view.sections[0]?.rows ?? []).map((r): ListRow => {
    const base = r.id ?? opensKey(r.opens);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { id: n > 1 ? `${base}#${n}` : base, label: r.label, value: r.value, ...(r.line ? { line: r.line } : {}), opens: r.opens };
  });
  return { rows, used: {}, count: rows.length };
}

type Fresh = { page: RowsPage; long: boolean; whole: Stretch; parts: Record<string, Stretch> };
const stretchOf = (p: RowsPage): Stretch => ({ rows: p.rows, next: p.next, count: p.count, state: "here" });

/**
 * A stretch as it stands on the screen, against the same one read again. Every row stays in its place, with its new words. A row that
 * is not in the answer has left only when the answer reaches past where it stood: new rows at the top push the last ones off its end. A
 * row that follows the last one here came up from the page below, into the room that one left. It is not new, and the next page brings it.
 */
export function heldAgainst(was: Stretch, fresh: Stretch): { now: Stretch; added: readonly string[]; gone: readonly string[]; moved: boolean } {
  const by = new Map(fresh.rows.map((r) => [r.id, r]));
  const had = new Set(was.rows.map((r) => r.id));
  const end = was.next === undefined ? fresh.rows.length : fresh.rows.findLastIndex((r) => had.has(r.id));
  const cameUp = was.next !== undefined && end >= 0 && end + 1 < fresh.rows.length;
  const added = fresh.rows.filter((r, i) => !had.has(r.id) && (i <= end || !cameUp)).map((r) => r.id);
  const reaches = fresh.next === undefined || cameUp ? was.rows.length : was.rows.findLastIndex((r) => by.has(r.id));
  const gone = was.rows.filter((r, i) => !by.has(r.id) && i <= reaches).map((r) => r.id);
  const stay = was.rows.filter((r) => by.has(r.id)).map((r) => r.id);
  const order = fresh.rows.filter((r) => had.has(r.id)).map((r) => r.id);
  const moved = stay.some((id, i) => id !== order[i]);
  const calm = !added.length && !gone.length && !moved;
  return { now: { rows: was.rows.map((r) => by.get(r.id) ?? r), next: calm && was.rows.length <= fresh.rows.length ? fresh.next : was.next, count: fresh.count, state: was.state }, added, gone, moved };
}

/** The rows on the screen: every row of the list, or those of the groups that are open. */
export const rowsShown = (n: ListNow): readonly ListRow[] => (n.page?.parts ? n.open.flatMap((id) => n.parts[id]?.rows ?? []) : (n.whole?.rows ?? []));
/** The records that are ticked, as an act names them. */
export const tickedRefs = (n: ListNow): Ref[] => [...n.ticked.values()].flatMap((r) => (isRef(r.opens) ? [r.opens] : []));

export function listStore(engine: Pick<Seam, "rows" | "resolve">, asking: Asking) {
  let now: ListNow = NO_LIST;
  let list: Pointer | null = null;
  /** Each new set, and each answer put in place, makes what was asked before it old. */
  let turn = 0;
  let stop: AbortController | null = null;
  let waiting: Fresh | null = null;
  let rereading = false;
  let again: (() => boolean) | null = null;
  /** Where the list is to be scrolled to, once its rows are here. */
  let scrollTo = 0;
  const ticks = new Map<string, ReadonlyMap<string, ListRow>>();
  const heard = new Set<() => void>();
  const put = (next: Partial<ListNow>) => {
    now = { ...now, ...next };
    for (const f of heard) f();
  };
  const fail = () => put({ busy: false, failed: true });

  /** One ask of the app. An app that never answers is given up, and so is an ask that a newer one replaced. */
  const ask = async (of: Pointer, more: { per: number; set?: ListSet | undefined; after?: string | undefined; within?: string | undefined }, signal: AbortSignal | undefined): Promise<{ page: RowsPage; long: boolean }> => {
    const own = new AbortController();
    const end = () => own.abort();
    signal?.addEventListener("abort", end, { once: true });
    const t = setTimeout(end, GIVEN_UP_MS);
    try {
      const over = new Promise<never>((_, no) => own.signal.addEventListener("abort", () => no(new Error("The list did not answer in time.")), { once: true }));
      const { set, after, within, per } = more;
      const got = engine.rows ? await Promise.race([engine.rows(asking, { list: of, per, ...(set ? { set } : {}), ...(after ? { after } : {}), ...(within ? { within } : {}) }, own.signal), over]) : null;
      return got ? { page: RowsPage.parse(got), long: true } : { page: wholeAsPage(await Promise.race([engine.resolve(asking, of), over])), long: false };
    } finally {
      clearTimeout(t);
      signal?.removeEventListener("abort", end);
    }
  };
  const read = async (of: Pointer, set: ListSet | undefined, want: Reach, signal: AbortSignal | undefined): Promise<Fresh> => {
    const upTo = (n: number) => Math.min(MOST, Math.max(PER, n));
    const { page, long } = await ask(of, { per: upTo(want.shown), set }, signal);
    const there = Object.entries(want.parts).filter(([id]) => page.parts?.some((p) => p.id === id));
    const parts = await Promise.all(there.map(async ([id, n]) => [id, stretchOf((await ask(of, { per: upTo(n), set: page.used, within: id }, signal)).page)] as const));
    return { page, long, whole: stretchOf(page), parts: Object.fromEntries(parts) };
  };
  /** What is ticked keeps the newest words of its row. */
  const freshTicks = (f: Fresh): ReadonlyMap<string, ListRow> => {
    if (!now.ticked.size) return now.ticked;
    const by = new Map([f.whole, ...Object.values(f.parts)].flatMap((s) => s.rows).map((r) => [r.id, r]));
    return new Map([...now.ticked].map(([id, r]) => [id, by.get(id) ?? r]));
  };
  const land = (f: Fresh) => {
    turn++;
    waiting = null;
    put({ page: f.page, long: f.long, whole: f.whole, parts: f.parts, open: Object.keys(f.parts), busy: false, failed: false, gone: new Set(), news: null, ticked: freshTicks(f) });
  };
  /** Puts new words where they are, and counts what a press would show. */
  const hold = (f: Fresh) => {
    if (!now.page || !now.whole || !!now.page.parts !== !!f.page.parts) return land(f);
    const whole = heldAgainst(now.whole, f.whole);
    const parts = Object.entries(now.parts).flatMap(([id, was]) => (f.parts[id] ? [[id, heldAgainst(was, f.parts[id])] as const] : []));
    const all = f.page.parts ? parts.map(([, h]) => h) : [whole];
    const had = now.page.parts ?? [];
    const groups = (f.page.parts ?? []).filter((p) => !had.some((h) => h.id === p.id)).length + had.filter((h) => !f.page.parts?.some((p) => p.id === h.id)).length;
    const news = { added: all.reduce((n, h) => n + h.added.length, 0), gone: all.reduce((n, h) => n + h.gone.length, 0), groups, moved: all.some((h) => h.moved) };
    const some = news.added > 0 || news.gone > 0 || news.groups > 0 || news.moved;
    waiting = some ? f : null;
    put({
      page: { ...f.page, ...(f.page.parts ? { parts: had.map((h) => f.page.parts?.find((p) => p.id === h.id) ?? h) } : {}) },
      whole: whole.now,
      parts: { ...now.parts, ...Object.fromEntries(parts.map(([id, h]) => [id, h.now])) },
      gone: new Set(all.flatMap((h) => h.gone)),
      news: some ? news : null,
      failed: false,
      ticked: freshTicks(f),
    });
  };
  const shownNow = (): Reach => ({ shown: now.whole?.rows.length ?? 0, parts: Object.fromEntries(now.open.map((id) => [id, now.parts[id]?.rows.length ?? 0])) });

  /** Reads the list for a set. What is on the screen stays, marked as old, until the answer is here. */
  const begin = (of: Pointer, set: ListSet | undefined, want: Reach) => {
    const mine = ++turn;
    stop?.abort();
    stop = new AbortController();
    waiting = null;
    read(of, set, want, stop.signal).then(
      (f) => (mine === turn ? land(f) : undefined),
      () => (mine === turn ? fail() : undefined),
    );
  };
  /** Reads again what is on the screen. One at a time: what is said while one is out is one more after it. */
  const reread = async (calm: () => boolean) => {
    if (!list || !now.page || now.busy) return;
    if (rereading) {
      // A person's own act wants the app's order at once, whatever was asked before it.
      const before = again;
      again = () => (before?.() ?? true) && calm();
      return;
    }
    rereading = true;
    const mine = turn;
    try {
      const f = await read(list, now.asked, shownNow(), stop?.signal);
      if (mine === turn) (calm() ? hold : land)(f);
    } catch {
      // What is on the screen stays. The next change reads again.
    } finally {
      rereading = false;
      const next = again;
      again = null;
      if (next) void reread(next);
    }
  };
  /** The next rows of the list, or of one group. */
  const next = async (within?: string) => {
    const of = list;
    const was = within === undefined ? now.whole : now.parts[within];
    if (!of || !now.page || now.busy || (was && was.state === "reading")) return;
    const at = turn;
    const keep = (s: Stretch) => (within === undefined ? put({ whole: s }) : put({ parts: { ...now.parts, [within]: s } }));
    const from: Stretch = was ?? { rows: [], next: undefined, count: now.page.parts?.find((p) => p.id === within)?.count ?? 0, state: "here" };
    keep({ ...from, state: "reading" });
    const here = () => (within === undefined ? now.whole : now.parts[within]);
    try {
      const { page } = await ask(of, { per: PER, set: now.page.used, after: from.next, within }, stop?.signal);
      const s = here();
      if (at !== turn || !s) return;
      const had = new Set(s.rows.map((r) => r.id));
      keep({ rows: [...s.rows, ...page.rows.filter((r) => !had.has(r.id))], next: page.next, count: page.count, state: "here" });
    } catch {
      const s = here();
      if (at === turn && s) keep({ ...s, state: "failed" });
    }
  };
  const setTicks = (t: ReadonlyMap<string, ListRow>, did: ListNow["did"] = null) => {
    ticks.set(now.of, t);
    put({ ticked: t, did });
  };

  return {
    now: () => now,
    watch(f: () => void) {
      heard.add(f);
      return () => void heard.delete(f);
    },
    /** The list a place shows, as it is set. `kept` is how far a person had read, when they come back to it. */
    show(of: Pointer, set: ListSet | undefined, kept?: KeptRows | undefined) {
      const key = listKey(of);
      const same = now.of === key;
      if (same && now.page && !now.failed && !now.busy && sameSet(now.asked, set)) return;
      list = of;
      if (same) put({ asked: set, busy: true, failed: false });
      else {
        if (kept && !ticks.has(key)) ticks.set(key, new Map(kept.ticked.map((r) => [r.id, r])));
        put({ ...NO_LIST, of: key, asked: set, busy: true, ticked: ticks.get(key) ?? NO_LIST.ticked });
      }
      // What was left is of the set it was left with. Another set is read from its start, with the groups that are open.
      const as = !same && kept && sameSet(kept.set, set) ? kept : null;
      scrollTo = as?.scroll ?? 0;
      begin(of, set, as ?? { shown: 0, parts: same ? shownNow().parts : {} });
    },
    /** Where to scroll to, once. */
    takeScroll(): number {
      const to = scrollTo;
      scrollTo = 0;
      return to;
    },
    /** The place was left. What was ticked stays for the visit. */
    hide() {
      turn++;
      stop?.abort();
      list = null;
      waiting = null;
      put({ ...NO_LIST });
    },
    /** Asks again after a read that failed. */
    retry() {
      if (!list) return;
      put({ busy: true, failed: false });
      begin(list, now.asked, shownNow());
    },
    more: next,
    /** Opens or folds a group. One that opens asks for its rows. */
    fold(id: string) {
      if (now.open.includes(id)) {
        put({ open: now.open.filter((x) => x !== id), parts: Object.fromEntries(Object.entries(now.parts).filter(([k]) => k !== id)) });
        return;
      }
      put({ open: [...now.open, id] });
      void next(id);
    },
    /** The app says a list changed. With nobody there to move a row under, it takes the app's own order. */
    changed(what: Pointer, away: () => boolean) {
      if (listKey(what) === now.of) void reread(() => !away());
    },
    /** The person went away, so what waited is put in place. */
    left() {
      if (waiting) land(waiting);
    },
    /** Shows what is new. It gives back the first new row, to bring into view. */
    take(): string | null {
      const f = waiting;
      if (!f) return null;
      const had = new Set(rowsShown(now).map((r) => r.id));
      land(f);
      return rowsShown(now).find((r) => !had.has(r.id))?.id ?? null;
    },
    /**
     * A person's own act on ticked rows was done. The ticks go from what it changed. One that was done in part keeps the ticks of what
     * is left, so a second press is for those alone. Then the list is read as it is now.
     */
    acted(on: readonly Pointer[], result: Pick<Result, "effect" | "changes">, says: Sentence) {
      const part = result.effect === "partly" || result.effect === "failed" || result.effect === "none";
      const did = new Set((part ? result.changes.map((c) => c.record) : on).map(listKey));
      setTicks(new Map([...now.ticked].filter(([, r]) => !did.has(opensKey(r.opens)))), { says, part });
      void reread(() => false);
    },
    /** Something was done elsewhere that may have changed the list, by this person. */
    refresh: () => void reread(() => false),
    /** Ticks rows, or takes their ticks off. No more than the most at once, and only what opens a record can be ticked. */
    tick(rows: readonly ListRow[], on: boolean) {
      const t = new Map(now.ticked);
      for (const r of rows) {
        if (!on) t.delete(r.id);
        else if (isRef(r.opens) && (t.has(r.id) || t.size < MOST_TICKED)) t.set(r.id, r);
      }
      setTicks(t);
    },
    clear: () => setTicks(new Map()),
    /** How far a person has read, for the place to keep. */
    kept: (scroll: number): KeptRows | undefined => (now.page ? { ...shownNow(), ...(now.asked ? { set: now.asked } : {}), scroll, ticked: [...now.ticked.values()] } : undefined),
    /** Whether the list can be filtered here, and whether something is on. It is what the filter icon says. */
    door: (): "none" | "off" | "on" => (!now.page || !(now.page.filters?.length || now.page.sorts?.length || now.page.groups?.length) ? "none" : partsOf(now.page.used, now.page).length ? "on" : "off"),
  };
}
export type ListStore = ReturnType<typeof listStore>;
