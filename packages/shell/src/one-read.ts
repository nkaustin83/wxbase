import type { Action, Asking, EntityView, Feed, Flow, FlowAsk, Glance, Heard, HistoryEntry, PageAsk, PageRead, Pointer, RowsAsk, RowsPage, Run } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";
import { listKey } from "./list-rows";

// Step 2.53, row P6: one read for a page's first paint, where the app has `open`. What the page asks for in one moment is gathered, and
// asked for once. A part the answer leaves out is asked for on its own, and so is every part when the answer fails. Nothing that reads
// knows of this: it is one engine over the app's own. An app with no `open` gets no such engine.

/** An answer that is this late is given up, and each part is asked for on its own. */
export const OPEN_GIVEN_UP_MS = 10_000;

/** One thing a part of the page asked for, and how it would be asked for on its own. */
type Want = { asking: Asking; ask: Partial<PageAsk>; about?: { on: Pointer; of: "view" | "history" | "actions" }; got: (o: PageRead) => unknown; alone: () => Promise<unknown>; land: (v: unknown) => void; fail: (e: unknown) => void };

/** The record whose three parts are all asked for at once. */
const wholeRecord = (wants: readonly Want[]): Pointer | undefined =>
  wants.find((w) => w.about?.of === "view" && (["history", "actions"] as const).every((of) => wants.some((x) => x.about?.of === of && listKey(x.about.on) === listKey(w.about?.on ?? x.about.on))))?.about?.on;

async function answerAll(open: NonNullable<Seam["open"]>, wants: readonly Want[]) {
  const record = wholeRecord(wants);
  const alone = (w: Want) => void w.alone().then(w.land, w.fail);
  const isRecord = (w: Want) => !!record && !!w.about && listKey(w.about.on) === listKey(record);
  const view = wants.find((w) => w.about?.of === "view" && !isRecord(w));
  // One read is for one person, and has one record, one view of another thing, one list and one Flow in it.
  const joins = (w: Want, i: number) => {
    if (w.asking !== wants[0]?.asking) return false;
    if (w.about) return isRecord(w) || w === view;
    return (["rows", "flow"] as const).every((part) => !w.ask[part] || wants.findIndex((x) => x.ask[part]) === i);
  };
  const together = wants.filter(joins);
  for (const w of wants) if (!together.includes(w)) alone(w);
  const [first] = together;
  // One thing is one ask as it is.
  if (!first || together.length < 2) return void together.forEach(alone);
  const ask: PageAsk = Object.assign({}, ...together.map((w) => w.ask), record ? { record } : {}, view?.about ? { view: view.about.on } : {});
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), OPEN_GIVEN_UP_MS);
  const late = new Promise<never>((_, no) => stop.signal.addEventListener("abort", () => no(new Error("The app did not answer in time.")), { once: true }));
  const got = await Promise.race([open(first.asking, ask, stop.signal), late]).catch((): PageRead => ({}));
  clearTimeout(t);
  for (const w of together) {
    const part = w === view ? got.view : w.got(got);
    if (part === undefined) alone(w);
    else w.land(part);
  }
}

/** The app's engine, with its reads gathered into one where it has `open`. */
export function oneRead<S extends Seam>(seam: S): S {
  const open = seam.open?.bind(seam);
  if (!open) return seam;
  let wants: Want[] = [];
  const want = <T>(asking: Asking, w: Pick<Want, "ask" | "about"> & { got: (o: PageRead) => T | undefined; alone: () => Promise<T> }): Promise<T> =>
    new Promise<T>((land, fail) => {
      // Every part of the page asks in the same moment, so the end of that moment is when all of it is known.
      if (!wants.length)
        queueMicrotask(() => {
          const now = wants;
          wants = [];
          void answerAll(open, now);
        });
      wants.push({ ...w, asking, land: land as (v: unknown) => void, fail });
    });
  const rows = seam.rows?.bind(seam);
  const flow = seam.flow?.bind(seam);
  const gathered: Partial<Seam> = {
    feed: (asking) => want<Feed>(asking, { ask: { feed: true }, got: (o) => o.feed, alone: () => seam.feed(asking) }),
    glance: (asking) => want<Glance[]>(asking, { ask: { glance: true }, got: (o) => o.glance, alone: () => seam.glance(asking) }),
    heard: (asking) => want<Heard>(asking, { ask: { heard: true }, got: (o) => o.heard, alone: () => seam.heard(asking) }),
    runs: (asking) => want<Run[]>(asking, { ask: { runs: true }, got: (o) => o.runs, alone: () => seam.runs(asking) }),
    resolve: (asking, on) => want<EntityView>(asking, { ask: {}, about: { on, of: "view" }, got: (o) => o.record?.view, alone: () => seam.resolve(asking, on) }),
    history: (asking, on) => (on ? want<HistoryEntry[]>(asking, { ask: {}, about: { on, of: "history" }, got: (o) => o.record?.history, alone: () => seam.history(asking, on) }) : seam.history(asking)),
    actions: (asking, targets) => {
      const [on, ...more] = targets;
      return on && !more.length ? want<Action[]>(asking, { ask: {}, about: { on, of: "actions" }, got: (o) => o.record?.actions, alone: () => seam.actions(asking, targets) }) : seam.actions(asking, targets);
    },
    ...(rows ? { rows: (asking: Asking, ask: RowsAsk, signal: AbortSignal) => want<RowsPage | null>(asking, { ask: { rows: ask }, got: (o) => o.rows, alone: () => rows(asking, ask, signal) }) } : {}),
    ...(flow ? { flow: (asking: Asking, ask: FlowAsk, signal: AbortSignal) => want<Flow>(asking, { ask: { flow: ask }, got: (o) => o.flow, alone: () => flow(asking, ask, signal) }) } : {}),
  };
  // An app's engine may be of a class, so all the rest of it is still called on the app's own.
  const kept = new Map<PropertyKey, unknown>();
  return new Proxy({} as S, {
    has: (_, name) => name in seam,
    get(_, name) {
      if (Object.hasOwn(gathered, name)) return gathered[name as keyof Seam];
      const own: unknown = Reflect.get(seam, name, seam);
      if (typeof own !== "function") return own;
      if (!kept.has(name)) kept.set(name, own.bind(seam));
      return kept.get(name);
    },
  });
}
