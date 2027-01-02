// Step 2.20, row S5: the demo app's long lists, and how it answers a page of rows. Everything in them is made up. The app filters,
// sorts, groups and counts. The page only asks.
import { type Action, type GroupAsk, type ListFilter, type ListRow, type ListSet, type Pointer, type Ref, type RowsAsk, RowsPage, type RunStage } from "@wxbase/contracts";
import { actions as ACTIONS, type Item } from "./example";

const APP = "demo";
/** Every order: several thousand, each one a record with something to do to it. */
export const ORDERS: Ref = { app: APP, type: "list", id: "orders", label: "Every order" };
/** What went out: each row leads to a page on another site, so it can't be ticked. The app stops counting at a thousand. */
export const SHIPPED: Ref = { app: APP, type: "list", id: "shipped", label: "What went out" };

const pick = <T>(all: readonly T[], n: number): T => all[n % all.length] as T;
const GOODS = ["blue blankets", "oak shelves", "tea towels", "desk lamps", "canvas bags", "door mats", "steel hooks", "glass jars", "wool socks", "picture frames", "garden gloves"];
const OWNERS = ["Ana Ruiz", "Ben Okafor", "Chloe Martin", "Dara Lindqvist", "Eli Navarro", "Farah Haddad", "Goran Petrov", "Hana Kimura", "Ines Duarte", "Jonas Weber", "Kira Osei", "Luca Bianchi", "Mina Rahimi", "Noor Aziz", "Owen Price"];
const TOWNS = ["Austin", "Boise", "Chicago", "Dayton", "El Paso", "Fresno", "Grand Rapids"];
const STAGES: readonly RunStage[] = ["queued", "working", "working", "needs-you", "stuck"];
const DAY_MS = 86_400_000;

/** One made-up order. The same number makes the same order each time. */
export function madeOrder(n: number, now: string): Item {
  const daysAgo = (n * 37 + (n >> 3)) % 190;
  const open = n % 5 !== 0;
  const owner = n % 23 ? pick(OWNERS, n * 7 + (n >> 4)) : "";
  const stage = pick(STAGES, n + Math.floor(n / 5));
  return {
    id: `o${n}`,
    // Every eleventh has the name of the one before it, so a second line is what tells them apart.
    title: `${10 + (((n % 11 ? n : n - 1) * 13) % 90)} ${pick(GOODS, n % 11 ? n : n - 1)}`,
    owner,
    waitingDays: daysAgo,
    since: new Date(Date.parse(now) - daysAgo * DAY_MS - (n % 600) * 60_000).toISOString(),
    blocks: n % 4,
    open,
    // "Needs you" is said to the person who looks, so only what waits on the first person wears it.
    ...(open ? { stage: stage === "needs-you" && owner !== OWNERS[0] ? "working" : stage } : n % 3 ? {} : { archived: true }),
    line: `Order ${1000 + n}, for ${pick(TOWNS, n * 5)}`,
  };
}
export const madeOrders = (count: number, now: string): Item[] => Array.from({ length: count }, (_, i) => madeOrder(i + 1, now));

export const stageOf = (i: Item): RunStage => (i.open ? (i.stage ?? "queued") : i.archived ? "cancelled" : "done");
/** The same words the row's own mark wears, so a filter and a row never call one thing by two names. */
const STAGE_NAMES: Readonly<Record<RunStage, string>> = { queued: "Queued", working: "Working", "needs-you": "Needs you", stuck: "Stuck", done: "Done", failed: "Failed", cancelled: "Cancelled" };
const ORDER_STAGES = ["queued", "working", "needs-you", "stuck", "done", "cancelled"] as const;
const ownerId = (i: Item) => i.owner || "nobody";
const goodsOf = (i: Item) => i.title.replace(/^\d+ /, "");
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = new Intl.PluralRules("en");
/** A number and its word stay on one line. */
const waited = (n: number) => (n ? `${n}\u00a0${plural.select(n) === "one" ? "day" : "days"}` : "since today");

/** The filters, the sorts and the groups of the orders. */
const FILTERS = (all: readonly Item[]): ListFilter[] => [
  { id: "stage", name: "Where it stands", many: true, options: ORDER_STAGES.map((id) => ({ id, name: STAGE_NAMES[id] })) },
  { id: "owner", name: "Waiting on", many: true, options: [...new Set(all.map(ownerId))].sort().map((id) => ({ id, name: id === "nobody" ? "Nobody named" : id })) },
  { id: "blocks", name: "Holds others up", options: [{ id: "yes", name: "Yes" }, { id: "no", name: "No" }] },
  { id: "came", name: "Came in", dates: true },
];
const SORTS = [
  { id: "new", name: "Newest first" },
  { id: "old", name: "Oldest first" },
  { id: "name", name: "By name" },
];
const GROUPS = [
  { id: "stage", name: "Where it stands" },
  { id: "owner", name: "Who it waits on" },
  { id: "goods", name: "What was ordered" },
];

const dayOf = (i: Item) => (i.since ?? "").slice(0, 10);
const has = (set: unknown, v: string): boolean => !Array.isArray(set) || set.includes(v);
/** Whether an order fits what is set. */
function fits(i: Item, set: ListSet): boolean {
  const f = set.filters ?? {};
  const came = f["came"];
  const range = came && !Array.isArray(came) ? came : {};
  return has(f["stage"], stageOf(i)) && has(f["owner"], ownerId(i)) && has(f["blocks"], i.blocks > 0 ? "yes" : "no") && (!range.from || dayOf(i) >= range.from) && (!range.to || dayOf(i) <= range.to);
}
const at = (i: Item) => Date.parse(i.since ?? "") || 0;
/** A tie goes by the id, so a page never skips a row or sends one twice. */
const BY: Record<string, (a: Item, b: Item) => number> = {
  new: (a, b) => at(b) - at(a) || a.id.localeCompare(b.id),
  old: (a, b) => at(a) - at(b) || a.id.localeCompare(b.id),
  name: (a, b) => goodsOf(a).localeCompare(goodsOf(b)) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id),
};
const underOf = (group: string | undefined, i: Item): { id: string; name: string } | undefined => {
  const st = stageOf(i);
  return group === "stage" ? { id: st, name: STAGE_NAMES[st] } : group === "owner" ? { id: ownerId(i), name: i.owner || "Nobody named" } : group === "goods" ? { id: goodsOf(i).replaceAll(" ", "-"), name: capital(goodsOf(i)) } : undefined;
};

/** The start of the orders, before a person sets anything: what is not done yet. */
const START: ListSet = { filters: { stage: ["queued", "working", "needs-you", "stuck"] }, sort: "new" };
/** Only what this list has. A name it does not know is left out, and `used` does not say it. */
function known(asked: ListSet, filters: readonly ListFilter[]): ListSet {
  const on = Object.entries(asked.filters ?? {}).filter(([id, v]) => {
    const f = filters.find((x) => x.id === id);
    return !!f && "dates" in f !== Array.isArray(v);
  });
  return {
    ...(on.length ? { filters: Object.fromEntries(on) } : {}),
    sort: SORTS.some((s) => s.id === asked.sort) ? (asked.sort as string) : "new",
    ...(GROUPS.some((g) => g.id === asked.group) ? { group: asked.group as string } : {}),
  };
}

/**
 * Step 2.65: what can be done to a whole group at once, when all of it is open. Each is one of the app's own acts with the bare verb, since
 * the page puts the number after it. Closing many says why, so the reason is in the history beside how many.
 */
/** Step 2.65: the demo app does this many of a group in one go, as an app with a limit does, and says what is left. */
export const MOST_AT_ONCE = 500;
const GROUP_ACTS: Action[] = ACTIONS.flatMap((a): Action[] =>
  a.id === "close-item"
    ? [{ ...a, verb: "Close", form: { fields: [{ kind: "words", id: "why", label: "Why are they closed?", required: true }] } }]
    : a.id === "send-reminder"
      ? [{ ...a, verb: "Send a reminder about" }]
      : [],
);
export const groupAct = (id: string): Action | undefined => GROUP_ACTS.find((a) => a.id === id);
/** Every group that is all open can be closed. A reminder is for what waits on somebody: a person's own group, and what needs you. */
const actsOf = (group: string | undefined, id: string): Action[] => GROUP_ACTS.filter((a) => a.id === "close-item" || (group === "owner" ? id !== "nobody" : id === "needs-you"));
/** Every order in one group, in the list's own order: the same ones its rows are read from. */
export function ordersIn(all: readonly Item[], g: GroupAsk): Item[] {
  const used = known(g.set, FILTERS(all));
  return all.filter((i) => fits(i, used) && underOf(used.group, i)?.id === g.within).sort(BY[used.sort ?? "new"]);
}

const rowOf = (i: Item, group: string | undefined): ListRow => {
  const under = underOf(group, i);
  return {
    id: i.id,
    label: i.title,
    ...(i.line ? { line: i.line } : {}),
    value: i.owner ? `Waiting on ${i.owner}, ${waited(i.waitingDays)}` : `Nobody named, ${waited(i.waitingDays)}`,
    stage: stageOf(i),
    ...(under ? { under } : {}),
    opens: { app: APP, type: "item", id: i.id, label: i.title },
  };
};

/** One page of the orders. */
export function orderRows(all: readonly Item[], ask: RowsAsk): RowsPage {
  const filters = FILTERS(all);
  const used = known(ask.set ?? START, filters);
  const { group } = used;
  const fit = all.filter((i) => fits(i, used)).sort(BY[used.sort ?? "new"]);
  // Two of its groups it can count at once. What was ordered it does not count, so the page draws those from the rows it has.
  const counted = group === "stage" || group === "owner";
  const by = new Map<string, { id: string; name: string; count: number; open: boolean }>();
  if (counted)
    for (const i of fit) {
      const u = underOf(group, i);
      if (u) by.set(u.id, { ...u, count: (by.get(u.id)?.count ?? 0) + 1, open: (by.get(u.id)?.open ?? true) && i.open });
    }
  const rank = (id: string) => (ORDER_STAGES as readonly string[]).indexOf(id);
  const parts = [...by.values()].sort((a, b) => (group === "stage" ? rank(a.id) - rank(b.id) : a.name.localeCompare(b.name))).map(({ open, ...p }) => (open ? { ...p, acts: actsOf(group, p.id), atOnce: MOST_AT_ONCE } : p));
  const order = (a: Item, b: Item) => (group === "goods" ? goodsOf(a).localeCompare(goodsOf(b)) : 0) || (BY[used.sort ?? "new"] ?? (() => 0))(a, b);
  const inOrder = group === "goods" ? [...fit].sort(order) : fit;
  const here = ask.within === undefined ? inOrder : inOrder.filter((i) => underOf(group, i)?.id === ask.within);
  // A page picks up after the last row that was sent, by where that row stands in the order. So a row that came or went in between moves
  // nothing, and the last one may have left the list itself.
  const last = ask.after === undefined ? undefined : all.find((i) => i.id === ask.after);
  const past = last ? here.findIndex((i) => order(i, last) > 0) : 0;
  const from = past < 0 ? here.length : past;
  const sent = here.slice(from, from + ask.per);
  const end = sent.at(-1);
  return RowsPage.parse({
    rows: sent.map((i) => rowOf(i, group)),
    used,
    count: here.length,
    ...(end && from + sent.length < here.length ? { next: end.id } : {}),
    filters,
    sorts: SORTS,
    groups: GROUPS,
    ...(counted ? { parts } : {}),
    many: true,
  });
}

const OUT = 2_600;
const STOPS_AT = 1_000;
/** One page of what went out. It has a sort and no filter, and every row leads to another site. */
export function shippedRows(ask: RowsAsk): RowsPage {
  const old = ask.set?.sort === "old";
  const from = Number(ask.after ?? 0);
  const rows = Array.from({ length: Math.min(ask.per, OUT - from) }, (_, k): ListRow => {
    const n = old ? from + k + 1 : OUT - from - k;
    return { id: `s${n}`, label: `${10 + ((n * 13) % 90)} ${pick(GOODS, n)} left the store`, line: `Parcel ${4000 + n}, to ${pick(TOWNS, n)}`, value: `Packed by ${pick(OWNERS, n)}`, opens: { address: `https://example.com/parcels/${4000 + n}` } };
  });
  const to = from + rows.length;
  return RowsPage.parse({ rows, used: { sort: old ? "old" : "new" }, count: { atLeast: Math.max(STOPS_AT, to) }, ...(to < OUT ? { next: String(to) } : {}), sorts: SORTS.slice(0, 2) });
}
export const isList = (p: Pointer, l: Ref): boolean => p.app === l.app && p.type === l.type && p.id === l.id;
