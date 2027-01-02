import { type Flow, type FlowItem, type FlowStep, keptStay, type Stay } from "@wxbase/contracts";

// Steps 2.51 and 2.52, rows S14 and S20: where each item of a Flow stood at a time, what changed when, and what a play shows. These are
// all of its rules, with no React in them. flow.tsx draws them. A run's play back uses the ones that are only about time.

/** A time on the page, in milliseconds. Null is now, so a page left open at now stays there when the Flow is read again. */
export type Shown = number | null;
/** An item with the times of its stays read once, since a drag asks for them many times a second. */
export type Timed = { item: FlowItem; times: readonly number[] };
export type FlowTimes = {
  steps: readonly FlowStep[];
  items: readonly Timed[];
  from: number;
  now: number;
  /** Every moment something changed after `from`, oldest first, each once. */
  changes: readonly number[];
};
export type Stood = Timed & { stay: Stay; since: number };

export function flowTimes(flow: Flow): FlowTimes {
  const from = Date.parse(flow.from);
  const items = flow.items.map((item) => ({ item, times: item.stays.map((s) => Date.parse(s.from)) }));
  const changes = [...new Set(items.flatMap((i) => i.times.filter((t) => t > from)))].sort((a, b) => a - b);
  return { steps: flow.steps, items, from, now: Date.parse(flow.at), changes };
}

/** How many of these times are at or before t. They are in order. */
export function upTo(times: readonly number[], t: number): number {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if ((times[mid] ?? Infinity) <= t) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** Where an item stood at a time, or null when it was not there yet. */
export function stoodAt(i: Timed, t: number): Stood | null {
  const n = upTo(i.times, t) - 1;
  const stay = i.item.stays[n];
  const since = i.times[n];
  return stay && since !== undefined ? { ...i, stay, since } : null;
}

const NEEDS = new Set<string | undefined>(["needs-you", "stuck", "failed"]);
/** Whether where it stands needs a person, in the words of row A14. */
export const needsPerson = (s: Stay): boolean => keptStay(s) && NEEDS.has(s.stage);
/** What needs a person first, then what has stood there longest. */
const inOrder = (a: Stood, b: Stood) => Number(needsPerson(b.stay)) - Number(needsPerson(a.stay)) || a.since - b.since || (a.item.id < b.item.id ? -1 : 1);

/** A Flow as it stood: each step's items in order, and those whose place then was not kept. */
export type Standing = { steps: readonly { step: FlowStep; items: readonly Stood[] }[]; unknown: readonly Stood[]; count: number; needing: readonly Stood[] };
export function standing(f: FlowTimes, shown: Shown): Standing {
  const t = shown ?? f.now;
  const by = new Map<string, Stood[]>(f.steps.map((s) => [s.id, []]));
  const unknown: Stood[] = [];
  let count = 0;
  for (const i of f.items) {
    const s = stoodAt(i, t);
    if (!s) continue;
    count += 1;
    (keptStay(s.stay) ? by.get(s.stay.step) : unknown)?.push(s);
  }
  const steps = f.steps.map((step) => ({ step, items: (by.get(step.id) ?? []).sort(inOrder) }));
  return { steps, unknown: unknown.sort(inOrder), count, needing: steps.flatMap((s) => s.items.filter((x) => needsPerson(x.stay))) };
}

/** Where everything is, as one line of words, to know when something changed its place. */
export const placesOf = (s: Standing): string => `${s.steps.map((x) => x.items.map((i) => i.item.id).join()).join("/")} ${s.unknown.map((i) => i.item.id).join()}`;

const stepName = (f: FlowTimes, id: string) => f.steps.find((s) => s.id === id)?.name ?? id;
/** After a play from `since`: where an item that moved came from. Null when it stands where it stood then. */
export function cameFrom(f: FlowTimes, i: Timed, since: number, shown: Shown): string | null {
  const t = shown ?? f.now;
  const end = upTo(i.times, t) - 1;
  const last = i.item.stays[end];
  if (!last || !keptStay(last)) return null;
  const start = upTo(i.times, since) - 1;
  const was = i.item.stays[start];
  if (!was) return "New here";
  if (!keptStay(was)) return "From a step not known";
  if (was.step !== last.step) return `From ${stepName(f, was.step)}`;
  return i.item.stays.slice(start + 1, end).some((s) => !keptStay(s) || s.step !== was.step) ? "Moved, and came back" : null;
}

/** The change before a time, and the one after it. Before the first is the start, and after the last is now. */
export function changeBefore(at: { changes: readonly number[]; from: number }, shown: Shown): Shown {
  // Now is how it stands since the last change, so one change earlier is just before that one: the one before it.
  const t = shown ?? at.changes.at(-1);
  return t === undefined ? null : (at.changes.findLast((c) => c < t) ?? at.from);
}
export const changeAfter = (at: { changes: readonly number[] }, shown: Shown): Shown => {
  if (shown === null) return null;
  const n = upTo(at.changes, shown);
  // The last change is how it stands now, so it is now.
  return n >= at.changes.length - 1 ? null : (at.changes[n] ?? null);
};

/** A play shows at most this many moments, so it ends in about ten seconds however much there was. */
export const MOST_MOMENTS = 24;
/** The moments a play shows after its start. It goes from change to change, so a quiet night takes no time. The last one is now. */
export function moments(changes: readonly number[], since: number): Shown[] {
  const left = changes.slice(upTo(changes, since));
  const jump = Math.max(1, Math.ceil(left.length / MOST_MOMENTS));
  const shown: Shown[] = left.filter((_, i) => (i + 1) % jump === 0 && i < left.length - 1);
  return [...shown, null];
}

/** Where a time sits between two others, from 0 to 1. */
export const shareOf = (at: { from: number; now: number }, t: number): number => (at.now > at.from ? Math.min(1, Math.max(0, (t - at.from) / (at.now - at.from))) : 1);

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
type Mark = { at: number; says: string };
const hourOf = new Intl.DateTimeFormat("en", { hour: "numeric" });
const dayOf = new Intl.DateTimeFormat("en", { weekday: "short" });
const dateOf = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const monthOf = new Intl.DateTimeFormat("en", { month: "short", year: "numeric" });
/** How wide a letter of a mark is at most, in px, since its words are not drawn yet. */
const LETTER = 8;
/**
 * The marks along a line of time: hours, days, dates or months, by how much it covers, and as many as fit. They fall on the reader's own
 * midnights, so a day that is 23 hours long keeps its place.
 */
export function marksOf(at: { from: number; now: number }, room: number): Mark[] {
  const long = at.now - at.from;
  if (long <= 0) return [];
  const [every, words] = long <= 2 * DAY ? [HOUR, hourOf] : long <= 9 * DAY ? [DAY, dayOf] : long <= 120 * DAY ? [DAY, dateOf] : [30 * DAY, monthOf];
  const most = Math.max(1, Math.floor(room / (words === monthOf ? 80 : 52)));
  const skip = Math.max(1, Math.ceil(long / every / most));
  // Hours go by ones that people count in.
  const by = every === HOUR ? ([1, 2, 3, 6, 12].find((h) => h >= skip) ?? 24) : skip;
  const d = new Date(at.from);
  d.setMinutes(0, 0, 0);
  if (every !== HOUR) d.setHours(0);
  if (words === monthOf) d.setDate(1);
  const next = () => (every === HOUR ? d.setHours(d.getHours() + 1) : words === monthOf ? d.setMonth(d.getMonth() + 1) : d.setDate(d.getDate() + 1));
  const marks: Mark[] = [];
  for (let n = 0; d.getTime() < at.now && n < 5_000; next()) {
    const fits = every === HOUR ? d.getHours() % by === 0 : n % by === 0;
    if (d.getTime() < at.from) continue;
    const says = words.format(d);
    // The last one is left out where the line ends before its words do. It was cut to one letter there.
    if (fits && (!room || !marks.length || (d.getTime() - at.from) / long <= 1 - (says.length * LETTER) / room)) marks.push({ at: d.getTime(), says });
    n += 1;
  }
  return marks;
}

const full = new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const far = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
/** A time as it is said on the page. One from another year says which. */
export const saidAt = (t: number, now: number): string => (new Date(t).getFullYear() === new Date(now).getFullYear() ? full : far).format(t);
