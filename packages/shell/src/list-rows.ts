// Step 2.20, rows S5, S20 and J4: a long list as the page holds it. It reads one page at a time, keeps what a person ticked, and when
// the app says the list changed it reads again and moves no row: it says what is new, with a press that shows it. Planning's change C1.
// This is all of its rules, with no React in it. long-list.tsx draws it.
import { type Action, type Asking, type Count, type EntityView, type GroupAsk, type ListPart, ListRow, ListSet, opensRecord, type Pointer, type Ref, type Result, RowsPage, type Sentence } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";
import { partsOf, sameSet } from "./list-set";
import { opensKey } from "./opens";

/** How many rows a page is, and the most the page asks for at once. */
export const PER = 50;
const MOST = 500;
/** How many rows may be ticked at once. */
export const MOST_TICKED = 200;
/** A read with no answer for this long is given up. */
const GIVEN_UP_MS = 20_000;
/** Step 2.32: the rest after a read the app asked for. A person reads a row or two in it, and a list that never stops is read 12 times a minute at most. */
export const REST_MS = 5_000;

/** A run of rows: the whole list, or one group of it. */
export type Stretch = { rows: readonly ListRow[]; next: string | undefined; count: Count; state: "here" | "reading" | "failed" };
/** What a change brought that is not on the screen yet: new rows, rows that left, and an order that is not the same. */
export type News = { added: number; gone: number; groups: number; moved: boolean };
/** How far a person had read: how many rows, and how many of each open group. */
type Reach = { shown: number; parts: Readonly<Record<string, number>> };
/** Step 2.33: the groups a person opened, true, or closed, false, by their own press. Each is named by what the list is grouped by, and its id. */
type Folds = Readonly<Record<string, boolean>>;
/** A list as it was left, so its place comes back so, through a reload too: its set, how far it was read, and what was ticked. */
export type KeptRows = Reach & { set?: ListSet | undefined; scroll: number; ticked: readonly ListRow[]; folds?: Folds | undefined };
/** Step 2.32: a person came back to more rows than are here: how many they had read, how many are here, and whether a read failed. */
export type Short = { had: number; here: number; failed: boolean };
/** Reads one back. What is not one is left out. */
export function keptRows(v: unknown): KeptRows | undefined {
  if (!v || typeof v !== "object") return undefined;
  const k = v as { set?: unknown; shown?: unknown; parts?: unknown; scroll?: unknown; ticked?: unknown; folds?: unknown };
  const set = ListSet.safeParse(k.set);
  const parts = k.parts && typeof k.parts === "object" ? Object.entries(k.parts).filter((p): p is [string, number] => typeof p[1] === "number") : [];
  const folds = k.folds && typeof k.folds === "object" ? Object.entries(k.folds).filter((p): p is [string, boolean] => typeof p[1] === "boolean") : [];
  return {
    ...(set.success ? { set: set.data } : {}),
    ...(folds.length ? { folds: Object.fromEntries(folds) } : {}),
    shown: typeof k.shown === "number" ? k.shown : 0,
    parts: Object.fromEntries(parts),
    scroll: typeof k.scroll === "number" ? k.scroll : 0,
    ticked: (Array.isArray(k.ticked) ? k.ticked : []).flatMap((r) => {
      const row = ListRow.safeParse(r);
      return row.success && opensRecord(row.data.opens) ? [row.data] : [];
    }),
  };
}

/**
 * Step 2.65, rows S5 and J4: one whole group a person acts on. `by` is what the list was grouped by, `at` where the group stood among the
 * others, and `ask` how a request names it. It is kept as it was pressed, since its last row may leave the list with the act.
 */
export type Group = { by: string; at: number; part: ListPart; ask: GroupAsk };
/**
 * What the last act in this list did. Nate's pick on undo-stays, Dec 31: "Until you do the next thing in that list, or leave it". So only the
 * next act, or leaving, takes it away.
 */
export type Did = {
  says: Sentence;
  /** Done in part, with no word of how many, so it is said as a warning. */
  part: boolean;
  /** Each run it took, in the order they were pressed, and how many it did. Undo takes back the last one first. */
  runs: readonly { id: string; did: number }[];
  /** Whether the act has Undo at all. */
  undo: boolean;
  /** It was taken back, here or in the work. */
  back?: true;
  /** For a whole group: which one, how many were done of how many it held, the most one press did, and what a press for the rest sends. */
  group?: { is: Group; done: number; of: number; most: number; action: Action; inputs: Readonly<Record<string, string>> };
};
/** What an act came back with, as the list needs it. */
export type Acted = { run: string; result: Pick<Result, "effect" | "changes" | "howMany">; says: Sentence; undo: boolean };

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
  /** Fewer rows are here than the person had read when they left. */
  short: Short | null;
  ticked: ReadonlyMap<string, ListRow>;
  did: Did | null;
};
export const NO_LIST: ListNow = { of: "", asked: undefined, page: null, whole: null, parts: {}, open: [], busy: false, failed: false, long: false, gone: new Set(), news: null, short: null, ticked: new Map(), did: null };

export const listKey = (p: Pointer): string => `${p.app}/${p.type}/${p.id}`;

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

type Fresh = { page: RowsPage; long: boolean; whole: Stretch; parts: Record<string, Stretch>; short: Short | null };
type Sent = Pick<RowsPage, "rows" | "next" | "count">;
const stretchOf = (p: Sent): Stretch => ({ rows: p.rows, next: p.next, count: p.count, state: "here" });

/**
 * Step 2.33: whether every row of every group fits on one page, so the groups start open. A list that starts grouped showed no row at
 * all, however short it was. A count of "at least" may be any number, so it does not fit.
 */
export function fitsOnePage(p: Pick<RowsPage, "count" | "parts">): boolean {
  const inGroups = (p.parts ?? []).reduce((n, g) => n + (typeof g.count === "number" ? g.count : Infinity), 0);
  return typeof p.count === "number" && Math.max(p.count, inGroups) <= PER;
}
/** Step 2.65: whether a group starts open: the whole list fits on one page, or the app says that this one does. */
const startsOpen = (page: RowsPage, id: string): boolean => fitsOnePage(page) || page.parts?.find((p) => p.id === id)?.open === true;
/** A group's rows, when the page of the whole list has every one of them already. Then the app is not asked for them again. */
function carried(page: RowsPage, group: ListPart, most: number): Sent | null {
  const rows = page.rows.filter((r) => r.under?.id === group.id);
  return rows.length === group.count && rows.length <= most ? { rows, count: group.count, next: undefined } : null;
}

/** Step 2.32: a read that ends before the rows on the screen do. One ask brings `MOST` rows, and a person may have read on past them. */
const cutShort = (was: Stretch, fresh: Stretch): boolean => fresh.next !== undefined && fresh.rows.length < was.rows.length;
/**
 * The last row on the screen that such a read reached. It is the middle one of the read's last three known rows, since one of them may
 * have come from far below, or gone down from the top.
 */
function reachedTo(was: Stretch, fresh: Stretch): number {
  const at = new Map(was.rows.map((r, i) => [r.id, i]));
  const last = fresh.rows.flatMap((r) => at.get(r.id) ?? []).slice(-3).sort((a, b) => a - b);
  return last[Math.floor((last.length - 1) / 2)] ?? -1;
}
/** An answer to be put in place, with the rows it did not reach under it, as they were. They would have gone from under a person. */
export function withRowsBelow(was: Stretch | undefined, fresh: Stretch): Stretch {
  if (!was || !cutShort(was, fresh)) return fresh;
  const by = new Set(fresh.rows.map((r) => r.id));
  const to = reachedTo(was, fresh);
  // With no row of the old ones in it, the two do not meet, so nobody can say what stands between them.
  const below = to < 0 ? [] : was.rows.slice(to + 1).filter((r) => !by.has(r.id));
  return below.length ? { ...fresh, rows: [...fresh.rows, ...below], next: was.next } : fresh;
}

/**
 * A stretch as it stands on the screen, against the same one read again. Every row stays in its place, with its new words. A row that
 * is not in the answer has left only when the answer reaches past where it stood: new rows at the top push the last ones off its end. A
 * row that follows the last one here came up from the page below, into the room that one left. It is not new, and the next page brings it.
 * Step 2.32: an answer that was cut short says nothing of the rows past its end.
 */
export function heldAgainst(was: Stretch, fresh: Stretch): { now: Stretch; added: readonly string[]; gone: readonly string[]; moved: boolean } {
  const by = new Map(fresh.rows.map((r) => [r.id, r]));
  const had = new Set(was.rows.map((r) => r.id));
  const end = was.next === undefined ? fresh.rows.length : fresh.rows.findLastIndex((r) => had.has(r.id));
  const cut = cutShort(was, fresh);
  const cameUp = !cut && was.next !== undefined && end >= 0 && end + 1 < fresh.rows.length;
  const added = fresh.rows.filter((r, i) => !had.has(r.id) && (i <= end || !cameUp)).map((r) => r.id);
  const reaches = cut ? reachedTo(was, fresh) : fresh.next === undefined || cameUp ? was.rows.length : was.rows.findLastIndex((r) => by.has(r.id));
  const gone = was.rows.filter((r, i) => !by.has(r.id) && i <= reaches).map((r) => r.id);
  const stay = was.rows.filter((r) => by.has(r.id)).map((r) => r.id);
  const order = fresh.rows.filter((r) => had.has(r.id)).map((r) => r.id);
  const moved = stay.some((id, i) => id !== order[i]);
  const calm = !added.length && !gone.length && !moved;
  return { now: { rows: was.rows.map((r) => by.get(r.id) ?? r), next: calm && was.rows.length <= fresh.rows.length ? fresh.next : was.next, count: fresh.count, state: was.state }, added, gone, moved };
}

/** The rows on the screen: every row of the list, or those of the groups that are open. */
export const rowsShown = (n: ListNow): readonly ListRow[] => (n.page?.parts ? n.open.flatMap((id) => n.parts[id]?.rows ?? []) : (n.whole?.rows ?? []));
/** Which group this is, for a person's own press on it: what the list is grouped by, and its id. */
const foldKey = (page: RowsPage, id: string): string => `${page.used.group ?? ""}/${id}`;
/** Step 2.65: a group as an act names it, with the number its button said. */
export const groupOf = (page: RowsPage, part: ListPart, after?: string): Group => ({
  by: page.used.group ?? "",
  at: page.parts?.findIndex((p) => p.id === part.id) ?? 0,
  part,
  ask: { set: page.used, within: part.id, saw: part.count, ...(after ? { after } : {}) },
});
export const IN_LIST = "::group::";
/** A group by a name of its own, for the words typed in a form about it. */
export const groupRef = (list: Ref, by: string, part: Pick<ListPart, "id" | "name">): Ref => ({ ...list, id: `${list.id}${IN_LIST}${by}/${part.id}`, label: part.name });
/** The list such a name is in. Any other pointer is given back as it is. */
export const listOfGroup = (p: Pointer): Pointer => ({ app: p.app, type: p.type, id: p.id.split(IN_LIST)[0] as string });
/** What is left of a group after a press that did so many of it. When the act took them out of the group, what it holds now is what is left. */
export function leftOf(did: Did, now: ListPart | undefined): number {
  if (!did.group || did.back) return 0;
  const { is, done, of } = did.group;
  const fewer = typeof now?.count === "number" && typeof is.part.count === "number" && now.count < is.part.count;
  return done < of ? (fewer ? (now.count as number) : of - done) : 0;
}
/** Whether what was done was done to this group, as the list is grouped now. */
export const didTo = (n: ListNow, id: string): Did | null => (n.did?.group && n.page?.parts && n.did.group.is.by === (n.page.used.group ?? "") && n.did.group.is.part.id === id ? n.did : null);
/** The groups as they are drawn: the app's own, and the one a person just emptied, where it stood, so what was done to it is still said there. */
export function partsShown(n: ListNow): readonly ListPart[] {
  const parts = n.page?.parts ?? [];
  const was = n.did?.group?.is;
  if (!was || !n.page?.parts || was.by !== (n.page.used.group ?? "") || parts.some((p) => p.id === was.part.id)) return parts;
  return [...parts.slice(0, was.at), { id: was.part.id, name: was.part.name, count: 0 }, ...parts.slice(was.at)];
}
/** Whether an act did less than it was asked to. */
const didLess = (r: Acted["result"]): boolean => (r.howMany ? r.howMany.done < r.howMany.of : r.effect === "partly" || r.effect === "failed" || r.effect === "none");
/** The records that are ticked, as an act names them. */
export const tickedRefs = (n: ListNow): Ref[] => [...n.ticked.values()].flatMap((r) => (opensRecord(r.opens) ? [r.opens] : []));

/**
 * A read of what is on the screen. `calm` moves no row under a person. `own` is for what the person did, which does not wait. `onward`
 * reads past what one ask brings.
 */
type Reread = { calm: () => boolean; own: boolean; onward: boolean };

export function listStore(engine: Pick<Seam, "rows" | "resolve">, asking: Asking) {
  let now: ListNow = NO_LIST;
  let list: Pointer | null = null;
  /** Each new set, and each answer put in place, makes what was asked before it old. */
  let turn = 0;
  let stop: AbortController | null = null;
  let waiting: Fresh | null = null;
  let rereading = false;
  /** The one read that waits: for the one that is out, or for the end of the rest. */
  let again: Reread | null = null;
  /** Runs while the list rests. */
  let rest: ReturnType<typeof setTimeout> | undefined;
  /** What the last new read asked for, so Try again asks the same. */
  let wanted: { reach: Reach; back: boolean } = { reach: { shown: 0, parts: {} }, back: false };
  let folds = new Map<string, boolean>();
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
  const upTo = (n: number) => Math.min(MOST, Math.max(PER, n));
  /** Reads on from a first page, ask by ask, until as many rows are here as are wanted, the list ends, or an ask fails. Step 2.32. */
  const readOn = async (of: Pointer, first: Sent, want: number, more: { set: ListSet; within?: string | undefined }, signal: AbortSignal | undefined): Promise<Stretch> => {
    let s = stretchOf(first);
    while (s.next !== undefined && s.rows.length < want) {
      try {
        const { page } = await ask(of, { ...more, per: Math.min(MOST, want - s.rows.length), after: s.next }, signal);
        const had = new Set(s.rows.map((r) => r.id));
        const came = page.rows.filter((r) => !had.has(r.id));
        // An app that says there is more, and sends nothing new, would be asked for ever.
        if (page.next !== undefined && !came.length) return { ...s, state: "failed" };
        s = { rows: [...s.rows, ...came], next: page.next, count: page.count, state: "here" };
      } catch {
        return { ...s, state: "failed" };
      }
    }
    return s;
  };
  const read = async (of: Pointer, set: ListSet | undefined, want: Reach, how: { onward: boolean; opens: (page: RowsPage, id: string) => boolean }, signal: AbortSignal | undefined): Promise<Fresh> => {
    const { page, long } = await ask(of, { per: upTo(want.shown), set }, signal);
    const asFar = (first: Sent, n: number, within?: string) => (how.onward ? readOn(of, first, n, { set: page.used, within }, signal) : stretchOf(first));
    const parts = await Promise.all(
      (page.parts ?? [])
        .filter((p) => how.opens(page, p.id))
        .map(async (p) => {
          const n = want.parts[p.id] ?? 0;
          const first = carried(page, p, upTo(n)) ?? (await ask(of, { per: upTo(n), set: page.used, within: p.id }, signal)).page;
          return [p.id, await asFar(first, n, p.id)] as const;
        }),
    );
    const whole = page.parts ? stretchOf(page) : await asFar(page, want.shown);
    // Step 2.32: only one who had read past what one ask brings can miss the place they were at.
    const all = [{ s: whole, n: page.parts ? 0 : want.shown }, ...parts.map(([id, s]) => ({ s, n: want.parts[id] ?? 0 }))];
    const short = how.onward ? all.filter(({ s, n }) => n > MOST && s.rows.length < n) : [];
    const sum = (ns: number[]) => ns.reduce((x, y) => x + y, 0);
    return {
      page,
      long,
      whole,
      parts: Object.fromEntries(parts),
      short: short.length ? { had: sum(short.map((x) => x.n)), here: sum(short.map((x) => x.s.rows.length)), failed: short.some((x) => x.s.state === "failed") } : null,
    };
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
    put({ page: f.page, long: f.long, whole: f.whole, parts: f.parts, open: (f.page.parts ?? []).flatMap((p) => (f.parts[p.id] ? [p.id] : [])), busy: false, failed: false, gone: new Set(), news: null, short: f.short, ticked: freshTicks(f) });
  };
  /** Puts a newer answer in place of what is on the screen. The rows it did not reach stay, and so does each group as the person has it. */
  const renew = (f: Fresh) => {
    const { page, whole, parts, open } = now;
    if (!page || !whole || !page.parts !== !f.page.parts) return land(f);
    const isNew = (id: string) => !page.parts?.some((p) => p.id === id);
    const stay = (f.page.parts ?? []).map((p) => p.id).filter((id) => open.includes(id) || (f.parts[id] && isNew(id) && folds.get(foldKey(f.page, id)) !== false));
    const next = Object.fromEntries(
      stay.flatMap((id) => {
        const s = f.parts[id] ? withRowsBelow(parts[id], f.parts[id]) : parts[id];
        return s ? [[id, s] as const] : [];
      }),
    );
    // A press for more rows that was out is asked again, since its answer was for the rows from before.
    const asked = [...(whole.state === "reading" ? [undefined] : []), ...stay.filter((id) => parts[id]?.state === "reading")];
    const here = (s: Stretch): Stretch => (s.state === "reading" ? { ...s, state: "here" } : s);
    land({ ...f, whole: withRowsBelow(whole, f.whole), parts: Object.fromEntries(Object.entries(next).map(([id, s]) => [id, here(s)])), short: null });
    for (const id of asked) {
      const s = id === undefined ? now.whole : now.parts[id];
      if (s && (s.next !== undefined || !s.rows.length)) void more(id);
    }
  };
  /** Puts new words where they are, and counts what a press would show. */
  const hold = (f: Fresh) => {
    if (!now.page || !now.whole || !now.page.parts !== !f.page.parts) return land(f);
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

  /** Ends the rest, and drops what waited for it. */
  const wake = () => {
    clearTimeout(rest);
    rest = undefined;
    again = null;
  };
  /** Reads for what waited, once no rest is on. What the person did does not wait for the rest. */
  const readWaiting = () => {
    if (again && (again.own || rest === undefined)) void reread(again);
  };
  /** Step 2.32: a list rests after a read the app asked for. What it says meanwhile is one read at the rest's end, however often it is said. */
  const startRest = () => {
    rest = setTimeout(() => {
      rest = undefined;
      readWaiting();
    }, REST_MS);
  };
  /** Reads the list for a set. What is on the screen stays, marked as old, until the answer is here. */
  const begin = (of: Pointer, set: ListSet | undefined, reach: Reach, back: boolean) => {
    const mine = ++turn;
    stop?.abort();
    stop = new AbortController();
    waiting = null;
    wanted = { reach, back };
    wake();
    // A person's own press on a group stands. With none, a group is as it was left, or as it starts.
    const opens = (page: RowsPage, id: string) => folds.get(foldKey(page, id)) ?? (Object.hasOwn(reach.parts, id) || startsOpen(page, id));
    read(of, set, reach, { onward: back, opens }, stop.signal).then(
      (f) => {
        if (mine !== turn) return;
        land(f);
        // It may have been on its way before what was said while it was out.
        readWaiting();
      },
      () => {
        if (mine !== turn) return;
        again = null;
        fail();
      },
    );
  };
  /** Reads again what is on the screen. One at a time, and no sooner than the rest is over, unless the person did something. */
  const reread = async (how: Reread) => {
    if (!list || (!now.page && !now.busy)) return;
    if (rereading || now.busy || (rest !== undefined && !how.own)) {
      // A person's own act wants the app's order at once, whatever was asked before it.
      const before = again;
      again = before ? { calm: () => before.calm() && how.calm(), own: before.own || how.own, onward: before.onward || how.onward } : how;
      return;
    }
    // This read is newer than all that waited.
    again = null;
    rereading = true;
    // A press that shows what is new makes no answer old. Only another list, or another set, does.
    const of = stop;
    const reach = shownNow();
    const had = now.page?.parts ?? [];
    const opens = (page: RowsPage, id: string) => Object.hasOwn(reach.parts, id) || (!had.some((p) => p.id === id) && (folds.get(foldKey(page, id)) ?? startsOpen(page, id)));
    const here = () => of === stop && !of?.signal.aborted;
    try {
      const f = await read(list, now.asked, reach, { onward: how.onward, opens }, of?.signal);
      if (here()) (how.calm() ? hold : renew)(f);
    } catch {
      // What is on the screen stays. The next change reads again.
    } finally {
      rereading = false;
      if (here()) {
        if (!how.own) startRest();
        readWaiting();
      }
    }
  };
  /** The next rows of the list, or of one group. */
  const more = async (within?: string) => {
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
      // The rows here are not as few as was said.
      if (now.short) put({ short: null });
    } catch {
      const s = here();
      if (at === turn && s) keep({ ...s, state: "failed" });
    }
  };
  const setTicks = (t: ReadonlyMap<string, ListRow>, did: ListNow["did"] = now.did) => {
    ticks.set(now.of, t);
    put({ ticked: t, did });
  };
  /** Reads the list as it is after a person's own act. A row past what one ask brings would stand there as it was before, so it goes on to it. */
  const readAfter = (did: ReadonlySet<string>) => {
    const onward = [now.whole, ...Object.values(now.parts)].some((s) => s?.rows.slice(MOST).some((r) => did.has(opensKey(r.opens))));
    void reread({ calm: () => false, own: true, onward });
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
        folds = new Map(Object.entries(kept?.folds ?? {}));
        if (kept && !ticks.has(key)) ticks.set(key, new Map(kept.ticked.map((r) => [r.id, r])));
        put({ ...NO_LIST, of: key, asked: set, busy: true, ticked: ticks.get(key) ?? NO_LIST.ticked });
      }
      // What was left is of the set it was left with. Another set is read from its start, with the groups that the person opened.
      const as = !same && kept && sameSet(kept.set, set) ? kept : null;
      scrollTo = as?.scroll ?? 0;
      const { page } = now;
      begin(of, set, as ?? { shown: 0, parts: same && page ? Object.fromEntries(Object.entries(shownNow().parts).filter(([id]) => folds.get(foldKey(page, id)))) : {} }, !!as);
    },
    /** Where to scroll to, once. */
    takeScroll(): number {
      const to = scrollTo;
      scrollTo = 0;
      return to;
    },
    /** They left the page and came back to it, as they left it. What the last act did is over. */
    wasLeft() {
      if (now.did) put({ did: null });
    },
    /** The place was left. What was ticked stays for the visit. */
    hide() {
      turn++;
      stop?.abort();
      wake();
      list = null;
      waiting = null;
      put({ ...NO_LIST });
    },
    /** Asks again after a read that failed. */
    retry() {
      if (!list) return;
      put({ busy: true, failed: false });
      begin(list, now.asked, wanted.reach, wanted.back);
    },
    more,
    /** Opens or folds a group. One that opens asks for its rows. */
    fold(id: string) {
      if (now.page) folds.set(foldKey(now.page, id), !now.open.includes(id));
      if (now.open.includes(id)) {
        put({ open: now.open.filter((x) => x !== id), parts: Object.fromEntries(Object.entries(now.parts).filter(([k]) => k !== id)) });
        return;
      }
      put({ open: [...now.open, id] });
      void more(id);
    },
    /** The app says a list changed. With nobody there to move a row under, it takes the app's own order. */
    changed(what: Pointer, away: () => boolean) {
      if (listKey(what) === now.of) void reread({ calm: () => !away(), own: false, onward: false });
    },
    /** The person went away, so what waited is put in place. */
    left() {
      if (waiting) renew(waiting);
    },
    /** Shows what is new. It gives back the first new row, to bring into view. */
    take(): string | null {
      const f = waiting;
      if (!f) return null;
      const had = new Set(rowsShown(now).map((r) => r.id));
      renew(f);
      return rowsShown(now).find((r) => !had.has(r.id))?.id ?? null;
    },
    /**
     * A person's own act on ticked rows was done. The ticks go from what it changed. One that was done in part keeps the ticks of what
     * is left, so a second press is for those alone. Then the list is read as it is now.
     */
    acted(on: readonly Pointer[], { run, result, says, undo }: Acted) {
      const part = didLess(result);
      const did = new Set((part ? result.changes.map((c) => c.record) : on).map(listKey));
      setTicks(new Map([...now.ticked].filter(([, r]) => !did.has(opensKey(r.opens)))), { says, part, runs: [{ id: run, did: did.size }], undo });
      readAfter(did);
    },
    /**
     * Step 2.65: a person's own act on a whole group was done. An app that does so many at a time says how many of how many. `goesOn` is a
     * press for the rest, so it counts on from what was done before it. The ticks go from what it changed.
     */
    actedOnGroup(is: Group, action: Action, inputs: Readonly<Record<string, string>>, { run, result, says, undo }: Acted, goesOn = false) {
      const before = goesOn && now.did?.group ? { ...now.did.group, runs: now.did.runs } : null;
      const held = typeof is.part.count === "number" ? is.part.count : is.part.count.atLeast;
      const here = result.howMany ?? (didLess(result) ? null : { done: held, of: held });
      const done = (before?.done ?? 0) + (here?.done ?? 0);
      const changed = new Set(result.changes.map((c) => listKey(c.record)));
      const all = here !== null && here.done === here.of;
      const inIt = new Set((now.parts[is.part.id]?.rows ?? []).map((r) => r.id));
      const stays = ([id, r]: [string, ListRow]) => !changed.has(opensKey(r.opens)) && !(all && (inIt.has(id) || r.under?.id === is.part.id));
      setTicks(new Map([...now.ticked].filter(stays)), {
        says,
        part: !here,
        runs: [...(before?.runs ?? []), { id: run, did: here?.done ?? 0 }],
        undo,
        group: { is: before?.is ?? is, done, of: done + (here ? here.of - here.done : 0), most: here?.done ?? 0, action, inputs },
      });
      readAfter(changed);
    },
    /** Step 2.65: what was ticked in a list that is not on the screen was done, by a yes that came after the person left it. */
    doneAway(of: Pointer, on: readonly Pointer[]) {
      const was = ticks.get(listKey(of));
      const did = new Set(on.map(listKey));
      if (was) ticks.set(listKey(of), new Map([...was].filter(([, r]) => !did.has(opensKey(r.opens)))));
    },
    /** Step 2.65: these runs were taken back, by Undo here or in the work. What could not be stays said as done, with Undo beside it. */
    tookBack(ids: readonly string[]) {
      const { did } = now;
      if (did && !did.back && did.runs.some((r) => ids.includes(r.id))) {
        const left = did.runs.filter((r) => !ids.includes(r.id));
        const fewer = did.group ? { ...did.group, done: left.reduce((n, r) => n + r.did, 0) } : undefined;
        put({ did: left.length ? { ...did, runs: left, ...(fewer ? { group: fewer } : {}) } : { ...did, back: true } });
      }
      void reread({ calm: () => false, own: true, onward: false });
    },
    /** Something was done elsewhere that may have changed the list, by this person, or a press found it is not as it stands here. */
    refresh: () => void reread({ calm: () => false, own: true, onward: false }),
    /** Ticks rows, or takes their ticks off. No more than the most at once, and only what opens a record can be ticked. */
    tick(rows: readonly ListRow[], on: boolean) {
      const t = new Map(now.ticked);
      for (const r of rows) {
        if (!on) t.delete(r.id);
        else if (opensRecord(r.opens) && (t.has(r.id) || t.size < MOST_TICKED)) t.set(r.id, r);
      }
      setTicks(t);
    },
    clear: () => setTicks(new Map()),
    /** How far a person has read, for the place to keep. */
    kept: (scroll: number): KeptRows | undefined => (now.page ? { ...shownNow(), ...(now.asked ? { set: now.asked } : {}), ...(folds.size ? { folds: Object.fromEntries(folds) } : {}), scroll, ticked: [...now.ticked.values()] } : undefined),
    /** Whether the list can be filtered here, and whether something is on. It is what the filter icon says. */
    door: (): "none" | "off" | "on" => (!now.page || !(now.page.filters?.length || now.page.sorts?.length || now.page.groups?.length) ? "none" : partsOf(now.page.used, now.page).length ? "on" : "off"),
  };
}
export type ListStore = ReturnType<typeof listStore>;
