// A demo engine behind the seam. It runs in memory over the example data, so the lab needs no server.
// Each run plays one of row A6's four conditions: normal, stale, interrupted, or partly failed.
// Step 1.9 adds what the work pane needs: every run, each run's outputs, a person's yes or no on a proposal,
// picking an interrupted run up where it stopped, and Undo from the trail.
import {
  Act,
  type Action,
  type Actor,
  around,
  asksFirst,
  type Card,
  type Change,
  type Changed,
  type Consequence,
  type EffectState,
  type EntityView,
  type Evidence,
  Feed,
  formProblem,
  Found,
  findIn,
  Glance,
  Gone,
  HistoryEntry,
  Outcome,
  Output,
  type Pointer,
  prepare,
  type ProgressEvent,
  ProgressStream,
  Proposal,
  type Ref,
  type Result,
  type Run,
  type RunTrouble,
  said,
  Search,
  type Sentence,
} from "@wxbase/contracts";
import { createLane, type Decision, type Lane, LinesFile, type Model, off, QuestionsFile } from "@wxbase/decide";
import laneLines from "./demo-lane/lines.json";
import laneQuestions from "./demo-lane/questions.json";
import { demoTalk, type Sayable, type TalkStore } from "./demo-talk";
import { actions as ACTIONS, type ExampleData, type Item } from "./example";
import { groupAct, isList, madeOrder, MOST_AT_ONCE, ORDERS, orderRows, ordersIn, SHIPPED, shippedRows } from "./demo-rows";
import { type Reader, request, type Seam } from "./seam";

export const conditions = ["normal", "stale", "interrupted", "partly-failed"] as const;
export type Condition = (typeof conditions)[number];

export type DemoOptions = {
  data: ExampleData;
  condition: Condition;
  /** Milliseconds between a run's events. 0 in tests. */
  tick: number;
  /** The clock, as an ISO time with its offset. */
  now: () => string;
  /** Row J10: the decision lane's model. Off unless a test brings the mock. No live model call exists. */
  model?: Model;
  /** The demo app's lines. Its own file is unsigned, so its job returns its floor. A test may bring signed ones. */
  lines?: LinesFile;
  /** How long the demo app takes to answer a search, in milliseconds, for these words. None unless a test asks. */
  searchDelay?: (words: string) => number;
  /** Row S7e: where the demo app keeps its talk between visits. Without one, it lives in memory. */
  talkStore?: TalkStore;
  /**
   * Step 1.60, Lines' door 22: a web page every run leads to, as a yes in Lines becomes a pull request. Its run uses it,
   * and makes one more output, whose finish links it. None unless the lab asks.
   */
  linkOut?: { label: string; address: string };
  /**
   * Step 2.20: orders of the long list, made up, beside the example's few items. The Brief and the short lists do not count them. With
   * them the demo app answers a page of rows. Without them it has no such call, as an app that leaves it out.
   */
  backlog?: readonly Item[];
  /** Step 1.66, Lines' door 23: the id of the person who owns the app, who may remove any line they see. None unless asked. */
  owner?: string;
};

const APP = "demo";
/** A list the demo app keeps: which items it shows, and what each row says. Glance figures count them. */
type List = { title: string; keep: (i: Item) => boolean; says?: (i: Item) => string };
/** An item that is not open says how it was shut: Archived by Archive it, or Closed. */
const shut = (i: Item) => (i.archived ? "Archived" : "Closed");
const standing = (i: Item) => (i.open ? `Open, ${days(i.waitingDays)}` : shut(i));
const LISTS: Record<string, List> = {
  items: { title: "Every item", keep: () => true },
  open: { title: "Open items", keep: (i) => i.open },
  due: { title: "Due this week", keep: (i) => i.open && i.waitingDays >= 5 },
  waiting: { title: "Waiting on others", keep: (i) => i.open && Boolean(i.owner) },
  holding: { title: "Holding others up", keep: (i) => i.open && i.blocks > 0, says: (i) => `${things(i.blocks)} ${i.blocks === 1 ? "waits" : "wait"} on it` },
  filed: { title: "Filed for you", keep: (i) => !i.open },
};

/** When each example item was opened. */
const OPENED_AT = "2026-11-29T09:00:00-06:00";
/** With a long list, the demo app stops counting what it finds here, and says at least so many. */
const STOPS_COUNTING = 100;
/** When the list was last synced, in the stale condition. */
const STALE_AT = "2026-12-01T09:00:00-06:00";
const DAY_MS = 86_400_000;
/** The demo app's own rule, which closes what nobody has touched. Row J3. */
const TIDY = { kind: "rule", name: "Close what nobody touches", owner: "Ana Ruiz" } as const;
const whole = new Intl.NumberFormat("en");
const plural = new Intl.PluralRules("en");
const things = (n: number) => `${whole.format(n)} ${plural.select(n) === "one" ? "thing" : "things"}`;
const days = (n: number) => `${whole.format(n)} ${plural.select(n) === "one" ? "day" : "days"}`;
const norm = (s: string) => s.toLowerCase().replace(/^the\s+/, "").trim();
/** Who said a line, as its channel shows it: the agent with who it answered for. */
const saidBy = (a: Actor) => (a.kind === "agent" ? `${a.name}, for ${a.actingFor}` : a.name);

const pointer = (i: Item): Pointer => ({ app: APP, type: "item", id: i.id });
const ref = (i: Item): Ref => ({ ...pointer(i), label: i.title });
const listRef: Ref = { app: APP, type: "list", id: "items", label: "Every item" };
const ownerRef = (i: Item): Ref => ({ app: APP, type: "person", id: i.owner || "nobody", label: i.owner || "Nobody named" });
/** Row S21: a sentence that says items' names, each one a mention of its item. */
const naming = (text: string, ...named: readonly Item[]): Sentence => said(text, ...named.map(ref));
/** The names of a few, and how many more, so a line about two hundred is still a line. */
const NAMED = 3;
const namesOf = (all: readonly Item[]): string => (all.length > NAMED + 1 ? `${all.slice(0, NAMED).map((i) => i.title).join(", ")} and ${whole.format(all.length - NAMED)} more` : all.map((i) => i.title).join(", "));
/** What a run did to its items, like "Close it: The March order, The welcome note". */
const doneTo = (a: Action, targets: readonly Item[]): Sentence => naming(`${a.verb}: ${namesOf(targets)}`, ...(targets.length > NAMED + 1 ? targets.slice(0, NAMED) : targets));

const action = (id: string): Action => {
  const a = ACTIONS.find((x) => x.id === id);
  if (!a) throw new Error(`The demo app has no action called ${id}.`);
  return a;
};

/** An item's status, in the words its record shows. */
const statusOf = (i: Item) => (i.open ? "Open" : shut(i));

/**
 * What an action changes on one item. `was` is its status before the run, since a result is told after the change has
 * landed. Without it, a run's result said its items went from Closed, which they were only once it was done.
 */
function change(a: Action, i: Item, was?: string): Change {
  const record = i.line ? { ...ref(i), label: `${i.title}, ${i.line.replace(/^Order/, "order").replace(/,.*$/, "")}` } : ref(i);
  if (a.id === "send-reminder") return { record, field: "Reminders sent", from: "0", to: "1" };
  return { record, field: "Status", from: was ?? statusOf(i), to: a.id === "archive-item" ? "Archived" : "Closed" };
}

/**
 * What an action causes beyond the change. Row A3: an outside effect and a compensation are said before the act.
 * Archiving something that other things wait on is a block. A block says what clears it.
 */
function causes(a: Action, items: readonly Item[]): Consequence[] {
  const touches = items.map(ref);
  const out: Consequence[] = [];
  // For many at once: how many emails, to how many people, and what becomes of one that nobody is named on.
  const [named, nobody] = [items.filter((i) => i.owner), items.filter((i) => !i.owner)];
  const people = new Set(named.map((i) => i.owner)).size;
  const emails = `${whole.format(named.length)} emails, to ${whole.format(people)} ${people === 1 ? "person" : "people"}. They cannot be taken back.${nobody.length ? ` ${whole.format(nobody.length)} of the ${whole.format(items.length)} ${nobody.length === 1 ? "has" : "have"} nobody named, so no email goes for ${nobody.length === 1 ? "it" : "them"}.` : ""}`;
  if (a.effect.reach === "outside") out.push({ level: "warn", says: items.length > NAMED + 1 ? emails : `${a.effect.what}. It cannot be taken back.`, touches });
  if (a.takeBack.way === "compensate") out.push({ level: "info", says: `It cannot be undone. ${a.takeBack.how}`, touches });
  const blocking = a.id === "archive-item" ? items.filter((i) => i.blocks > 0) : [];
  for (const i of blocking) out.push({ level: "block", says: naming(`${things(i.blocks)} ${i.blocks === 1 ? "waits" : "wait"} on ${i.title}.`, i), touches: [ref(i)], clears: "Finish or move what waits on it first." });
  return out;
}

function effectOf(a: Action, done: number, total: number): EffectState {
  if (done === 0) return total ? "failed" : "none";
  if (done < total) return "partly";
  return a.effect.reach === "outside" ? "pending" : "happened";
}

/** What a run made: one output, its start and its finish. Row W1. */
function outputOf(id: string, a: Action, done: readonly Item[], at: string, act?: Act): Output {
  const title = `${a.verb}: ${namesOf(done)}`;
  // Step 1.47: a reminder a person accepted from a draft says its own words.
  const own = act?.request.inputs.words;
  if (a.id === "send-reminder") {
    const says = (i: Item) => (typeof own === "string" ? own : `A quick reminder. This has waited ${days(i.waitingDays)}.${i.blocks ? ` ${things(i.blocks)} ${i.blocks === 1 ? "waits" : "wait"} on it.` : ""}`);
    return Output.parse({
      id,
      title,
      at,
      start: { kind: "empty", says: "No reminder yet." },
      finish: { kind: "text", text: done.map((i) => `To: ${i.owner || "the owner"}\nAbout: ${i.title}\n\n${says(i)}`).join("\n\n") },
    });
  }
  const to = a.id === "archive-item" ? "Archived" : "Closed";
  return Output.parse({
    id,
    title,
    at,
    start: { kind: "text", text: done.map((i) => `${i.title}: Open`).join("\n") },
    finish: { kind: "text", text: done.map((i) => `${i.title}: ${to}`).join("\n") },
  });
}

type Held = {
  run: Run;
  events: ProgressEvent[];
  listeners: Set<(e: ProgressEvent) => void>;
  action: Action;
  act: Act;
  targets: Item[];
  done: Item[];
  remaining: Item[];
  outputs: Output[];
  result: Result;
  line: string;
  undone: boolean;
  /** Step 1.101: a rule filed it before this visit. It has a line and an Undo, and is not one of this visit's runs. */
  filed?: true;
  /** Each target's status before the run, by its id, so the result says where each one came from. */
  was: Readonly<Record<string, string>>;
  /** Step 2.65: how many the whole group held, for an act on all of it. */
  of?: number | undefined;
};

/** What the demo engine is: the seam, its reader, its lane, and which things have a channel. */
export type DemoEngine = Seam & { read: Reader; lane: Lane; channels: (p: Pointer) => boolean; /** Step 2.20: orders that come in while a person looks at the list, and ones someone else closed. The app then says the list changed. */ backlog?: { comes: (count: number) => void; closes: (ids: readonly string[]) => void } };

export function demoEngine(o: DemoOptions): DemoEngine {
  const items = new Map([...o.data.items, ...(o.backlog ?? [])].map((i) => [i.id, { ...i }]));
  /** Step 2.20: the example's own few items. The long list's orders are found, opened and acted on, and the Brief does not count them. */
  const few = new Set(o.data.items.map((i) => i.id));
  const own = () => [...items.values()].filter((i) => few.has(i.id));
  const orders = () => [...items.values()].filter((i) => !few.has(i.id));
  const listeners = new Set<(what: Changed) => void>();
  const listChanged = () => listeners.forEach((tell) => tell({ list: ORDERS }));
  // Row S7b: a person has an id. The example names each one.
  const personNamed = (name: string) => ({ kind: "person" as const, id: o.data.people.find((p) => p.name === name)?.id ?? name, name });
  // Row S7e: each item has a channel, found by its item. Nobody makes one by hand.
  // Row S7e: "The top record has one too." The demo app's top record is its season, the scope the rail names.
  const talk = demoTalk({
    app: APP,
    data: o.data,
    now: o.now,
    store: o.talkStore,
    owner: o.owner,
    titleOf: (p) => (p.type === "top" ? (p.id === o.data.top.id ? o.data.top.title : null) : p.type === "item" ? (items.get(p.id)?.title ?? null) : null),
  });
  // Row J1: the demo app's own lane, with its own questions and lines. A rule finds a likely copy first. The lane only
  // scores it, and with the model off, the job's floor asks with both choices.
  const lane = createLane({ app: APP, model: o.model ?? off, questions: QuestionsFile.parse(laneQuestions), lines: o.lines ?? LinesFile.parse(laneLines), actions: ACTIONS, now: o.now });
  /**
   * When an item began to wait. Step 1.78: a real time that never moves while the item waits, as 0.7.6 asks of every app.
   * It was counted back from the clock at each feed, so it moved on each day, and a Done older than the item's days came
   * back open with nothing new asked.
   */
  const startedAt = Date.parse(o.now());
  const since = (i: Item) => i.since ?? new Date(startedAt - i.waitingDays * DAY_MS).toISOString();
  const held = new Map<string, Held>();
  const proposals = new Map<string, Proposal>();
  /** Step 2.65: a draft for a whole group, by its proposal: the request it came from, and how many the group held. */
  const groupDrafts = new Map<string, { act: Act; of: number }>();
  const trail: HistoryEntry[] = [];
  /** Which items each trail line is about. */
  const lineAbout = new Map<string, Set<string>>();
  let n = 0;
  const next = (p: string) => `${p}${++n}`;
  const stale = o.condition === "stale";
  const evidence = (): Evidence[] => [
    { source: "Item list", asOf: stale ? STALE_AT : o.now(), by: "system", stale, link: { record: listRef } },
    ...(o.linkOut ? [{ source: o.linkOut.label, asOf: o.now(), by: "system" as const, stale: false, link: { address: o.linkOut.address } }] : []),
  ];
  /** Door 22: the run's outputs, and with a link out, one more whose finish links it. */
  const madeBy = (made: Output): Output[] =>
    o.linkOut ? [made, Output.parse({ id: next("o"), title: o.linkOut.label, at: made.at, start: { kind: "empty", says: "Nothing yet." }, finish: { kind: "link", label: o.linkOut.label, address: o.linkOut.address } })] : [made];
  const line = (entry: Omit<HistoryEntry, "id">, about: readonly Item[]) => {
    const id = next("h");
    trail.push(HistoryEntry.parse({ id, ...entry }));
    lineAbout.set(id, new Set(about.map((i) => i.id)));
    return id;
  };

  // Each item starts with the line that opened it, so a Record has a history from the first look.
  for (const i of own()) {
    line({ at: OPENED_AT, who: i.owner ? personNamed(i.owner) : { kind: "system", name: "The demo app" }, did: naming(`Opened ${i.title}`, i), takeBack: { way: "none" } }, [i]);
  }

  /** Sends new events to whoever listens, one tick apart, after what was already sent. */
  const emit = (h: Held, fresh: readonly ProgressEvent[]) => {
    h.events.push(...fresh);
    ProgressStream.parse(h.events);
    const last = h.events.at(-1);
    if (last) h.run = { ...h.run, stage: last.stage };
    for (const listen of h.listeners) fresh.forEach((e, i) => setTimeout(() => listen(e), o.tick * (i + 1)));
  };

  const apply = (a: Action, done: readonly Item[]) => {
    for (const i of done) {
      if (a.id !== "close-item" && a.id !== "archive-item") continue;
      i.open = false;
      i.archived = a.id === "archive-item";
    }
    if (done.some((i) => !few.has(i.id))) listChanged();
  };

  /** Step 2.65: what was done to a whole group, with why, when the person said it. */
  const groupSays = (h: Held, of: number): Sentence => {
    const why = h.act.request.inputs["why"];
    const n = `${whole.format(h.done.length)}${h.done.length < of ? ` of ${whole.format(of)}` : ""} ${of === 1 ? "order" : "orders"}`;
    return `${h.action.id === "close-item" ? `Closed ${n}` : `Sent a reminder about ${n}`}.${typeof why === "string" ? ` Why: ${why.replace(/[.\s]+$/, "")}.` : ""}`;
  };
  const resultOf = (h: Held): Result => ({
    ...(h.of === undefined ? {} : { howMany: { done: h.done.length, of: h.of } }),
    says: h.of !== undefined ? groupSays(h, h.of) : h.done.length === h.targets.length ? `${h.action.verb}: done for ${things(h.done.length)}.` : `${h.action.verb}: done for ${things(h.done.length)} of ${whole.format(h.targets.length)}.`,
    evidence: evidence(),
    assumptions: stale ? ["The item list is three days old. Something may have changed since."] : [],
    changes: h.done.map((i) => change(h.action, i, h.was[i.id])),
    effect: h.undone ? "undone" : effectOf(h.action, h.done.length, h.targets.length),
  });

  /** Step 1.90: a run as the app tells it, with what really happened as things stand now, so an Undo shows there too. */
  const told = (h: Held): Run => ({ ...h.run, effect: h.result.effect });

  /** Plays one run under the engine's condition. Row A14: one list of stages. Row A6: what went wrong. */
  function play(a: Action, act: Act, targets: Item[], at: string, of?: number): Held {
    const id = next("r");
    const total = targets.length;
    const events: ProgressEvent[] = [];
    const say = (stage: ProgressEvent["stage"], says: Sentence, done?: number, failed?: number) => {
      events.push({ run: id, seq: events.length, at, stage, says, ...(done === undefined ? {} : { partial: { done, total, failed: failed ?? 0 } }) });
    };
    say("queued", "Waiting for a slot.");
    say("working", `Working on ${things(total)}.`, 0, 0);
    const stopAt = o.condition === "interrupted" ? Math.floor(total / 2) : total;
    const failing = o.condition === "partly-failed" ? 1 : 0;
    const done: Item[] = [];
    const every = Math.max(1, Math.ceil(total / 12));
    targets.slice(0, stopAt).forEach((item, i) => {
      if (i < total - failing) done.push(item);
      // A run on many says how far it is now and then, and not once for each.
      if ((i + 1) % every === 0 || i + 1 === stopAt) say("working", doneTo(a, [item]), done.length, i + 1 - done.length);
    });
    const failed = stopAt - done.length;
    let trouble: RunTrouble = { trouble: "none" };
    if (o.condition === "normal") say("done", "Done.");
    if (o.condition === "stale") {
      say("done", "Done, from a list last synced three days ago.");
      trouble = { trouble: "stale", source: "Item list", asOf: STALE_AT };
    }
    if (o.condition === "interrupted") {
      say("stuck", `Stopped after ${whole.format(stopAt)} of ${things(total)}. It can pick up where it stopped.`);
      trouble = { trouble: "interrupted", atStep: stopAt, canResume: true };
    }
    if (o.condition === "partly-failed") {
      say(done.length ? "done" : "failed", done.length ? `Done, with ${whole.format(failed)} failed.` : "It failed.");
      trouble = { trouble: "partly-failed", label: a.verb, done: done.length, failed, why: "The item changed while the run was on it.", kept: done.length ? `The ${things(done.length)} done stay done.` : "Nothing was changed." };
    }
    ProgressStream.parse(events);
    const run: Run = { id, title: doneTo(a, targets), stage: events.at(-1)?.stage ?? "queued", trouble };
    const was = Object.fromEntries(targets.map((i) => [i.id, statusOf(i)]));
    apply(a, done);
    const h: Held = { run, events, listeners: new Set(), action: a, act, targets, done, remaining: o.condition === "interrupted" ? targets.slice(stopAt) : [], outputs: [], result: undefined as unknown as Result, line: "", undone: false, was, of };
    h.result = resultOf(h);
    h.outputs = done.length ? madeBy(outputOf(next("o"), a, done, at, act)) : [];
    // Row A2: the trail records the caller with the request. Row S7b: the line names who did it, and how to take it back.
    h.line = line({ at, who: act.caller.who, did: run.title, run: id, act, takeBack: a.takeBack }, targets);
    held.set(id, h);
    return h;
  }

  // Step 1.101, row J3: what a rule closed before this visit has its own line in the trail, so Undo on its filed card takes
  // it back. Before, the card said Closed it, and nothing in the history had.
  for (const i of own()) {
    if (i.open) continue;
    const at = o.now();
    const a = action("close-item");
    const title = naming(`Closed ${i.title}`, i);
    const id = `filed-${i.id}`;
    const act = Act.parse({ request: request(a.id, [pointer(i)], {}), caller: { who: TIDY, how: "rule", where: "web" } });
    const h: Held = { run: { id, title, stage: "done", trouble: { trouble: "none" } }, events: [{ run: id, seq: 0, at, stage: "done", says: "Done." }], listeners: new Set(), action: a, act, targets: [i], done: [i], remaining: [], outputs: [], result: undefined as unknown as Result, line: id, undone: false, filed: true, was: { [i.id]: "Open" } };
    h.result = resultOf(h);
    trail.push(HistoryEntry.parse({ id, at, who: TIDY, did: title, run: id, act, takeBack: a.takeBack }));
    lineAbout.set(id, new Set([i.id]));
    held.set(id, h);
  }

  const read: Reader = (text, context) => {
    const m = /^\s*(close|archive|send a reminder (?:about|for)|send reminders (?:about|for)|remind about)\s+(.+?)[\s.]*$/i.exec(text);
    const verb = m?.[1]?.toLowerCase();
    const said = m?.[2] ?? "";
    const which = verb === "close" ? "close-item" : verb === "archive" ? "archive-item" : "send-reminder";
    // Row A15: "these" and words like it mean what is in the tray, and only what is still there.
    if (verb && /^(these|them|this|it|those|the picked|what is in the tray)$/i.test(said.trim())) {
      const picked = (context?.selection ?? []).filter((r) => r.app === APP && r.type === "item" && items.has(r.id));
      return picked.length ? { action: which, targets: picked.map((r) => ({ app: r.app, type: r.type, id: r.id })) } : null;
    }
    const names = said.split(/\s*,\s*|\s+and\s+/i).filter(Boolean);
    if (!verb || !names.length) return null;
    const targets: Pointer[] = [];
    for (const name of names) {
      const want = norm(name);
      const all = [...items.values()];
      const hit = all.find((i) => norm(i.title) === want) ?? all.find((i) => norm(i.title).includes(want));
      if (!hit) return null;
      targets.push(pointer(hit));
    }
    return { action: which, targets };
  };

  const heldBy = (id: string) => {
    const h = held.get(id);
    if (!h) throw new Gone(`No run called ${id}.`);
    return h;
  };

  const engine: DemoEngine = {
    lane,
    read,
    channels: (p) => p.app === APP && (p.type === "item" || p.type === "top"),
    post: talk.post,
    talk: talk.talk,
    seen: talk.seen,
    heard: talk.heard,
    landed: talk.landed,
    changed(_asking, tell) {
      listeners.add(tell);
      return () => void listeners.delete(tell);
    },
    ...(o.backlog
      ? {
          async rows(_asking, ask, signal) {
            await Promise.resolve();
            if (signal.aborted) throw new DOMException("A newer ask replaced this one.", "AbortError");
            // It answers a page only for its two long lists. Its short ones are read whole.
            return isList(ask.list, ORDERS) ? orderRows(orders(), ask) : isList(ask.list, SHIPPED) ? shippedRows(ask) : null;
          },
          backlog: {
            comes(count) {
              const from = orders().length;
              for (let k = 1; k <= count; k++) {
                const made = { ...madeOrder(9_000 + from + k, o.now()), open: true, stage: "queued" as const, waitingDays: 0, since: new Date(Date.parse(o.now()) + k * 1000).toISOString() };
                items.set(made.id, made);
              }
              listChanged();
            },
            closes(ids) {
              for (const id of ids) {
                const i = items.get(id);
                if (i) i.open = false;
              }
              listChanged();
            },
          },
        } satisfies Partial<DemoEngine>
      : {}),

    async resolve(_asking, p) {
      // Row S7e: the top record, the season the whole app is about. Its rows are the lists in it.
      if (p.type === "top") {
        if (p.id !== o.data.top.id) throw new Gone("That is not the demo app's top record.");
        return {
          ref: { app: APP, type: "top", id: o.data.top.id, label: o.data.top.title },
          title: o.data.top.title,
          crumb: [],
          badges: [],
          sections: [{ label: "Lists", rows: Object.entries(LISTS).map(([id, l]) => ({ label: l.title, value: things(own().filter(l.keep).length), opens: { app: APP, type: "list", id, label: l.title } })) }],
          actions: [],
          evidence: evidence(),
        } satisfies EntityView;
      }
      // Row S5: every row and figure opens something. So every kind of thing a row can name resolves: items, lists, people.
      if (p.type === "list" || p.type === "person") {
        // Step 2.20: a long list, opened by itself, says what it is. Its rows are on its own place.
        const long = [ORDERS, SHIPPED].find((l) => o.backlog && isList(p, l));
        if (long) return { ref: long, title: long.label, crumb: [], badges: [], says: isList(p, ORDERS) ? `${whole.format(orders().length)} orders. The list is a place of its own.` : "Each one leads to its parcel's page, on another site.", sections: [], history: false, actions: [], evidence: evidence() } satisfies EntityView;
        const all = p.type === "person" ? [...items.values()] : own();
        const list: List | undefined = p.type === "list" ? LISTS[p.id] : { title: p.id === "nobody" ? "Nobody named" : p.id, keep: (i: Item) => i.open && (i.owner || "nobody") === p.id };
        if (!list) throw new Gone(`The demo app has no list called ${p.id}.`);
        const shown = all.filter(list.keep);
        return {
          ref: { ...p, label: list.title },
          title: list.title,
          crumb: p.id === "items" ? [] : [listRef],
          // No count badge: a number that opens nothing is a dead end, row S5. The rows below are the count.
          badges: [],
          sections: shown.length
            ? [{ label: p.type === "person" ? "Waiting on them" : "Items", rows: shown.map((i) => ({ label: i.title, value: (list.says ?? standing)(i), opens: ref(i) })) }]
            : [],
          actions: [],
          evidence: evidence(),
        } satisfies EntityView;
      }
      const i = items.get(p.id);
      if (!i || p.type !== "item") throw new Gone();
      return {
        ref: ref(i),
        title: i.title,
        crumb: [few.has(i.id) ? listRef : ORDERS],
        ...(i.line ? { says: `${i.line}.` } : {}),
        work: i.open ? "ready" : "finished",
        badges: i.open ? (i.waitingDays >= 5 ? [{ label: "Waiting", tone: "caution" }] : []) : [{ label: shut(i), tone: "good" }],
        sections: [
          {
            label: "About",
            rows: [
              { label: "Waiting on", value: i.owner || "Nobody named", opens: ownerRef(i) },
              { label: "Waiting", value: days(i.waitingDays), opens: ref(i) },
              { label: "Blocks", value: things(i.blocks), opens: few.has(i.id) ? listRef : ORDERS },
            ],
          },
        ],
        actions: ACTIONS.filter((a) => a.id !== "keep-item").map((a) => a.id),
        evidence: evidence(),
      } satisfies EntityView;
    },

    async actions() {
      return ACTIONS.filter((a) => a.id !== "keep-item");
    },

    async act(input) {
      // Row A2: the act refuses a request that comes without its caller, or with the caller inside it.
      const a = Act.parse(input);
      const act = ACTIONS.find((x) => x.id === a.request.action);
      if (!act) return Outcome.parse({ outcome: "refused", why: `This app has no action called ${a.request.action}.` });
      const { group } = a.request;
      const inGroup = group && o.backlog && a.request.targets.every((t) => isList(t, ORDERS)) ? ordersIn(orders(), group) : undefined;
      if (group) {
        // Row J4: what a page sends is never proof, so the app asks again whether this can be done to a whole group, and whether it says why.
        const can = groupAct(act.id);
        if (!inGroup || !can) return Outcome.parse({ outcome: "refused", why: "That can't be done to a whole group here." });
        const no = formProblem(can.form, a.request.inputs);
        if (no) return Outcome.parse({ outcome: "refused", why: no.says });
        if (!inGroup.length) return Outcome.parse({ outcome: "refused", why: "Nothing is left in that group." });
        // Those that came in since were never on the button the person read.
        if (typeof group.saw === "number" && inGroup.length > group.saw) return Outcome.parse({ outcome: "refused", why: `The group holds ${whole.format(inGroup.length)} now. Look at it again first.` });
      }
      const found = inGroup ? inGroup.slice(0, MOST_AT_ONCE) : a.request.targets.map((t) => items.get(t.id));
      if (found.some((i) => !i)) return Outcome.parse({ outcome: "refused", why: "One of the things it names is not here." });
      const targets = found.filter((i): i is Item => i !== undefined);
      const at = o.now();
      const caused = causes(act, targets);
      // Step 2.30: a reminder goes only where someone is named. The work said each of 50 gets one, and then that two do not.
      const named = act.id === "send-reminder" ? targets.filter((i) => i.owner) : targets;
      const changing = named.length ? named : targets;

      // Row J4: a person's click is a yes. A rule, the agent, or a bulk edit asks first for anything outside, or with no Undo.
      // Row A3: a block asks first for anyone, and the verb waits until it is cleared.
      if (asksFirst(act, a.caller, a.generated === true) || caused.some((c) => c.level === "block")) {
        const proposal = Proposal.parse({
          id: next("p"),
          says: doneTo(act, changing),
          changes: changing.map((i) => change(act, i)),
          causes: caused,
          action: act,
          // Row S7c: nobody reviews their own draft. What a person pressed on many things is drawn up by the app, so the yes is theirs.
          review: { state: "waiting", draftedBy: a.caller.who.kind === "person" ? { kind: "system", name: "The demo app" } : a.caller.who, at },
        });
        proposals.set(proposal.id, proposal);
        if (inGroup) groupDrafts.set(proposal.id, { act: a, of: inGroup.length });
        return Outcome.parse({ outcome: "asks", proposal });
      }
      const h = play(act, a, targets, at, inGroup?.length);
      return Outcome.parse({ outcome: "done", run: h.run.id, result: h.result });
    },

    async decide(asking, id, yes) {
      const { who } = asking;
      const p = proposals.get(id);
      if (!p) throw new Error(`No proposal called ${id}.`);
      if (p.review.state !== "waiting") return { proposal: p, outcome: null };
      const at = o.now();
      if (!yes) {
        const no = Proposal.parse({ ...p, review: { state: "rejected", draftedBy: p.review.draftedBy, decidedBy: who, at } });
        proposals.set(id, no);
        return { proposal: no, outcome: Outcome.parse({ outcome: "refused", why: "Not done. You said no." }) };
      }
      if (p.causes.some((c) => c.level === "block")) return { proposal: p, outcome: Outcome.parse({ outcome: "refused", why: "It waits until the block is cleared." }) };
      // Row S7c: one drafts, another decides. The yes is that person's own click, so it is a yes for row J4.
      const ok = Proposal.parse({ ...p, review: { state: "approved", draftedBy: p.review.draftedBy, decidedBy: who, at } });
      proposals.set(id, ok);
      const caller = { ...asking, how: "click" as const, where: "web" as const };
      const drafted = groupDrafts.get(id);
      if (drafted) {
        // The ones the draft named, and no others, though the group may hold more by now.
        const targets = p.changes.flatMap((c) => items.get(c.record.id) ?? []);
        const h = play(p.action, { ...drafted.act, caller }, targets, at, drafted.of);
        return { proposal: ok, outcome: Outcome.parse({ outcome: "done", run: h.run.id, result: h.result }) };
      }
      const outcome = await engine.act({ request: request(p.action.id, p.changes.map((c) => c.record), {}), caller });
      return { proposal: ok, outcome };
    },

    events(_asking, id, listen) {
      const h = heldBy(id);
      const timers = h.events.map((e, i) => setTimeout(() => listen(e), o.tick * i));
      h.listeners.add(listen);
      return () => {
        timers.forEach(clearTimeout);
        h.listeners.delete(listen);
      };
    },

    async run(_asking, id) {
      return told(heldBy(id));
    },

    async runs() {
      return [...held.values()].filter((h) => !h.filed).map(told);
    },

    async outputs(_asking, id) {
      return heldBy(id).outputs;
    },

    async resume({ who }, id) {
      const h = heldBy(id);
      if (h.run.trouble.trouble !== "interrupted" || !h.remaining.length) return Outcome.parse({ outcome: "refused", why: "That run is not waiting to pick up." });
      const at = o.now();
      const total = h.targets.length;
      const fresh: ProgressEvent[] = [];
      let seq = h.events.length;
      const doneBefore = h.done.length;
      h.remaining.forEach((item, i) => {
        fresh.push({ run: id, seq: seq++, at, stage: "working", says: doneTo(h.action, [item]), partial: { done: doneBefore + i + 1, total, failed: 0 } });
      });
      fresh.push({ run: id, seq: seq++, at, stage: "done", says: "Done. It picked up where it stopped." });
      apply(h.action, h.remaining);
      h.done = [...h.done, ...h.remaining];
      h.remaining = [];
      h.run = { ...h.run, trouble: { trouble: "none" } };
      emit(h, fresh);
      h.result = resultOf(h);
      h.outputs = madeBy(outputOf(next("o"), h.action, h.done, at, h.act));
      line({ at, who, did: around("Picked up: ", h.run.title), run: id, takeBack: { way: "none" } }, h.targets);
      return Outcome.parse({ outcome: "done", run: id, result: h.result });
    },

    async undo({ who }, lineId) {
      const entry = trail.find((t) => t.id === lineId);
      const h = entry?.run ? held.get(entry.run) : undefined;
      if (!entry || !h) return Outcome.parse({ outcome: "refused", why: "There is nothing to take back on that line." });
      if (h.action.takeBack.way !== "undo") return Outcome.parse({ outcome: "refused", why: "It has no Undo." });
      if (h.undone) return Outcome.parse({ outcome: "refused", why: "It is already undone." });
      for (const i of h.done) {
        i.open = true;
        i.archived = false;
      }
      h.undone = true;
      h.result = resultOf(h);
      line({ at: o.now(), who, did: around("Undid: ", h.run.title), run: h.run.id, takeBack: { way: "none" } }, h.targets);
      return Outcome.parse({ outcome: "done", run: h.run.id, result: h.result });
    },

    async glance() {
      // Row S5: each figure is counted from the list it opens, so the number and what it opens always agree.
      const all = own();
      const shown = (id: string) => all.filter((LISTS[id] as List).keep);
      const open = shown("open");
      const due = shown("due");
      const late = due.filter((i) => i.waitingDays > 7).length;
      const waiting = shown("waiting");
      const holding = shown("holding");
      const listOf = (id: string): Ref => ({ app: APP, type: "list", id, label: (LISTS[id] as List).title });
      return [
        { label: "Open items", value: open.length, reading: open.length ? `the oldest has waited ${days(Math.max(...open.map((i) => i.waitingDays)))}` : "none open", opens: listOf("open") },
        { label: "Due this week", value: due.length, reading: late === 0 ? "none past a week" : late === 1 ? "one is past a week" : `${late} are past a week`, opens: listOf("due") },
        { label: "Waiting on others", value: waiting.length, reading: `on ${new Set(waiting.map((i) => i.owner)).size === 1 ? "one person" : `${new Set(waiting.map((i) => i.owner)).size} people`}`, opens: listOf("waiting") },
        { label: "Held up", value: holding.reduce((n, i) => n + i.blocks, 0), reading: holding.length === 1 ? "by one item" : `by ${holding.length} items`, opens: listOf("holding") },
      ].map((g) => Glance.parse(g));
    },

    async feed() {
      const all = own();
      // Step 1.101, row J3: what a rule filed, and what a person took back. That one asks now, and has no other card.
      const filed = [...held.values()].filter((h) => h.filed);
      const back = new Set(filed.filter((h) => h.undone).flatMap((h) => h.done.map((i) => i.id)));
      const open = all.filter((i) => i.open && !back.has(i.id));
      const ev = evidence();
      const cards: Card[] = [];
      // Step 1.25, row F9: when each began to wait, so the Brief can filter by date and sort by age.
      for (const i of open.filter((x) => !x.duplicate && x.waitingDays >= 5)) {
        cards.push({
          id: `remind-${i.id}`,
          kind: "reminder",
          rank: cards.length,
          since: since(i),
          section: "decide",
          band: "likely",
          title: naming(`${i.title} has waited ${days(i.waitingDays)}`, i),
          about: [ref(i)],
          call: { says: i.blocks ? `Send a reminder. ${things(i.blocks)} ${i.blocks === 1 ? "waits" : "wait"} on it.` : "Send a reminder.", action: action("send-reminder") },
          alternates: [{ says: "Close it instead. It was handled another way.", action: action("close-item") }],
          // Row F1: the reminder goes to the person it waits on. For that person, the Brief leads with Open it.
          ...(i.owner ? { waitsOn: { who: personNamed(i.owner).id } } : {}),
          evidence: ev,
          rows: [
            { label: "Waiting on", value: i.owner || "Nobody named", opens: ownerRef(i) },
            { label: "Blocks", value: things(i.blocks), opens: ref(i) },
          ],
        });
      }
      for (const i of open.filter((x) => x.duplicate)) {
        // The lane scores what a rule found. The items' words go to it as data. The band comes back, never an act.
        const d: Decision = await lane.ask("copy", { item: { title: i.title, waitingOn: i.owner }, others: open.filter((x) => x.id !== i.id).map((x) => ({ title: x.title, waitingOn: x.owner })) });
        // Who prepared it: the rule, when the job returned its floor, or the model, when it answered.
        const by = d.floor ? ("rule" as const) : ("model" as const);
        const base = { id: `copy-${i.id}`, kind: "cleanup", rank: cards.length, since: since(i), about: [ref(i)], evidence: ev.map((e) => ({ ...e, by })), rows: [{ label: "Waiting on", value: i.owner || "Nobody named", opens: ownerRef(i) }] };
        if (d.band === "sure") cards.push({ ...base, section: "filed", band: "sure", title: naming(`${i.title} looked like a copy`, i), call: d.call });
        else cards.push({ ...base, section: "decide", band: d.band, title: naming(`${i.title} looks like a copy`, i), call: d.call, alternates: d.alternates });
      }
      for (const h of filed) {
        for (const i of h.done) {
          const base = { id: `closed-${i.id}`, kind: "cleanup", rank: cards.length, about: [ref(i)], evidence: ev, rows: [] };
          if (!h.undone) cards.push({ ...base, section: "filed", band: "sure", title: naming(`${i.title} was closed`, i), call: { says: "Closed it. Nobody had touched it in a while.", action: action("close-item") }, line: h.line });
          else if (i.open) cards.push({ ...base, section: "decide", band: "likely", title: naming(`${i.title} is open again`, i), call: { says: "Close it. Nobody has touched it in a while.", action: action("close-item") }, alternates: [{ says: "Leave it open.", action: action("keep-item") }] });
        }
      }
      for (const i of open.filter((x) => !x.duplicate && x.waitingDays < 5)) {
        cards.push({ id: `fine-${i.id}`, kind: "item", rank: cards.length, section: "nothing", title: naming(`${i.title} is on track`, i), about: [ref(i)], evidence: ev, rows: [{ label: "Waiting on", value: i.owner || "Nobody named", opens: ownerRef(i) }] });
      }
      return Feed.parse({ app: APP, asOf: o.now(), cards });
    },

    async history(_asking, about) {
      return about ? trail.filter((h) => lineAbout.get(h.id)?.has(about.id)) : [...trail];
    },

    // Row S27: the demo app's half of Find anything. It holds its records in memory, so it runs the same matcher the
    // shell runs over what a person kept. Each kind sends its first few and counts the rest, and Show all picks up there.
    async search({ who }, input, signal) {
      const ask = Search.parse(input);
      const replaced = () => new DOMException("A newer search replaced this one.", "AbortError");
      const wait = o.searchDelay?.(ask.words) ?? 0;
      if (wait > 0)
        await new Promise<void>((done, fail) => {
          const t = setTimeout(done, wait);
          signal?.addEventListener("abort", () => (clearTimeout(t), fail(replaced())), { once: true });
        });
      if (signal?.aborted) throw replaced();
      const all = [...items.values()];
      const people = [...new Map(all.map((i) => [i.owner || "nobody", ownerRef(i)])).values()];
      // Row S27 from step 1.18: a line is found by its words alone, so its words are what the matcher reads first. Its
      // hit names its channel's record, and shows who said it before its words. A tie goes to the newer line.
      const lines = talk.sayable(who).map((l) => ({ label: l.words, ref: l.on, said: l, at: Date.parse(l.at), day: l.at.slice(0, 10) }));
      const groups: { kind: string; words: string; things: { label: string; line?: string; ref: Ref; said?: Sayable; at?: number; day?: string }[] }[] = [
        { kind: "item", words: "Items", things: all.map((i) => ({ label: i.title, line: `${i.line ? `${i.line}. ` : ""}Waiting on ${i.owner || "nobody named"}`, ref: ref(i), day: since(i).slice(0, 10) })) },
        { kind: "person", words: "People", things: people.map((r) => ({ label: r.label, ref: r })) },
        { kind: "list", words: "Lists", things: Object.entries(LISTS).map(([id, l]) => ({ label: l.title, ref: { app: APP, type: "list", id, label: l.title } satisfies Ref })) },
        { kind: "line", words: "Said in channels", things: lines },
      ];
      const asked = groups.filter((g) => (ask.after ? g.kind === ask.after.kind : !ask.kinds || ask.kinds.includes(g.kind)));
      const kinds: Found["kinds"] = [];
      const hits: Found["hits"] = [];
      for (const g of asked) {
        // Step 2.20: kept to days, only what has a day is in it.
        const things = ask.from || ask.to ? g.things.filter((t) => t.day !== undefined && (!ask.from || t.day >= ask.from) && (!ask.to || t.day <= ask.to)) : g.things;
        const found = findIn(prepare(things), ask.words, (t) => t.at ?? 0);
        if (!found.length) continue;
        const from = ask.after ? Number(ask.after.cursor) : 0;
        const sent = found.slice(from, from + ask.per);
        const next = from + sent.length;
        kinds.push({ kind: g.kind, words: g.words, count: o.backlog && next < found.length && found.length > STOPS_COUNTING ? { atLeast: STOPS_COUNTING } : found.length, ...(from > 0 ? { before: from } : {}), ...(next < found.length ? { cursor: String(next) } : {}) });
        for (const f of sent) {
          const s = f.thing.said;
          if (!s) {
            hits.push({ ref: f.thing.ref, kind: g.kind, ...(f.thing.line === undefined ? {} : { line: f.thing.line }), matched: f.match.matched });
            continue;
          }
          // Who said it, then its words. What matched in the words moves along by the words before them.
          const before = `${saidBy(s.by)}: `;
          const matched = f.match.matched.map((m) => ({ in: "line" as const, at: m.at.map(([a, b]): [number, number] => [a + before.length, b + before.length]) }));
          hits.push({ ref: s.on, kind: g.kind, line: before + s.words, matched, when: s.at, said: s.id });
        }
      }
      return Found.parse({ kinds, hits, ...(o.backlog ? { dated: true } : {}) });
    },
  };
  return engine;
}
