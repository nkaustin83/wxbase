import type { Card, Line } from "@wxbase/contracts";
import { SettingsChoice } from "./settings-panel";

/**
 * Step 1.25, row F9: the Brief's filter and sort. Nate's pick, Dec 7: "Filter and sort, as sketched". It read: "The Brief
 * gets both. Start here stays on the app's pick wherever your sort puts it." What a person picked is kept by the page
 * for the visit, as Later and Done are.
 */
export type BriefDate = "any" | "week" | "older";
export type BriefStatus = "all" | "open" | "later" | "done";
export type BriefSort = "app" | "old" | "new" | "type";
export type BriefFilter = { type: string; date: BriefDate; status: BriefStatus; sort: BriefSort };
export const noBriefFilter: BriefFilter = { type: "all", date: "any", status: "all", sort: "app" };

/** The type of a line that names you, beside the kinds of the cards. */
export const NAMED_TYPE = "named";

type Choice<T extends string> = { id: T; name: string };
const DATES: readonly Choice<BriefDate>[] = [
  { id: "any", name: "Any" },
  { id: "week", name: "This week" },
  { id: "older", name: "Older" },
];
const STATUSES: readonly Choice<BriefStatus>[] = [
  { id: "all", name: "All" },
  { id: "open", name: "Open" },
  { id: "later", name: "Later" },
  { id: "done", name: "Done" },
];
const SORTS: readonly Choice<BriefSort>[] = [
  { id: "app", name: "The Brief's order" },
  { id: "old", name: "Oldest first" },
  { id: "new", name: "Newest first" },
  { id: "type", name: "By type" },
];

/** A kind, as a choice: the app's own word, as the card's tag shows it, with a capital. */
const kindWords = (kind: string): string => {
  const words = kind.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The types on this Brief: each kind of decision card, in the app's order, then lines that name you, when there are any. */
export const briefTypes = (cards: readonly Card[], lines: readonly Line[]): Choice<string>[] => {
  const kinds = [...new Set(cards.filter((c) => c.section === "decide").map((c) => c.kind))].filter((k) => k !== NAMED_TYPE);
  return [...kinds.map((k) => ({ id: k, name: kindWords(k) })), ...(lines.length ? [{ id: NAMED_TYPE, name: "Named you" }] : [])];
};

/** Whether a date means anything here. Row S5: a filter that does nothing is a dead end. */
export const briefDated = (cards: readonly Card[], lines: readonly Line[]): boolean => lines.length > 0 || cards.some((c) => c.section === "decide" && c.since !== undefined);

/** The words of each pick that is not the first choice, in the menu's order. A sort is one of them. */
export const briefFilterNames = (f: BriefFilter, types: readonly Choice<string>[]): string[] => [
  ...(f.type === noBriefFilter.type ? [] : [types.find((t) => t.id === f.type)?.name ?? kindWords(f.type)]),
  ...(f.date === noBriefFilter.date ? [] : DATES.filter((d) => d.id === f.date).map((d) => d.name)),
  ...(f.status === noBriefFilter.status ? [] : STATUSES.filter((s) => s.id === f.status).map((s) => s.name)),
  ...(f.sort === noBriefFilter.sort ? [] : SORTS.filter((s) => s.id === f.sort).map((s) => s.name)),
];

/** A filter or a sort is on. The filter icon says so, in ink. */
export const briefFilterOn = (f: BriefFilter): boolean => f.type !== noBriefFilter.type || f.date !== noBriefFilter.date || f.status !== noBriefFilter.status || f.sort !== noBriefFilter.sort;

/** One thing on the Brief, as the filter reads it: its type, when it began to wait, and where it stands. */
export type BriefThing = { type: string; since?: string | undefined; status: "open" | "later" | "done" };

const WEEK_MS = 7 * 86_400_000;

/** Whether one thing shows under the filter. A thing with no date matches no date but Any. */
export const briefMatches = (f: BriefFilter, t: BriefThing, asOf: string): boolean => {
  if (f.type !== noBriefFilter.type && t.type !== f.type) return false;
  if (f.status !== noBriefFilter.status && t.status !== f.status) return false;
  if (f.date === "any") return true;
  if (t.since === undefined) return false;
  const waited = Date.parse(asOf) - Date.parse(t.since);
  return f.date === "week" ? waited <= WEEK_MS : waited > WEEK_MS;
};

/**
 * One part of the Brief in the person's order. The app's order breaks a tie. By age, a thing with no date goes after the
 * dated ones. By type, the types go in the menu's order.
 */
export function briefSort<T>(list: readonly T[], sort: BriefSort, of: (t: T) => BriefThing, types: readonly Choice<string>[]): T[] {
  if (sort === "app") return [...list];
  const order = types.map((t) => t.id);
  const age = (t: T): number => {
    const s = of(t).since;
    return s === undefined ? Number.NaN : Date.parse(s);
  };
  const key = (t: T): number => {
    if (sort === "type") {
      const at = order.indexOf(of(t).type);
      return at < 0 ? order.length : at;
    }
    const a = age(t);
    if (Number.isNaN(a)) return Number.POSITIVE_INFINITY;
    return sort === "old" ? a : -a;
  };
  // Array sort keeps equal keys in the order they came, which is the app's.
  return [...list].sort((x, y) => {
    const a = key(x);
    const b = key(y);
    return a === b ? 0 : a < b ? -1 : 1;
  });
}

/**
 * The Brief's part of the filter icon's menu, under the strip's three ways. Type, Date, Status, and Sort, then what is
 * on, with Clear. Row S5: the page says what a filter hides.
 */
export function BriefFilterChoice({ value, onChange, types, dated }: { value: BriefFilter; onChange: (f: BriefFilter) => void; types: readonly Choice<string>[]; dated: boolean }) {
  const names = briefFilterNames(value, types);
  return (
    <>
      <SettingsChoice label="Type" value={value.type} options={[{ id: "all", name: "All" }, ...types]} onChange={(type) => onChange({ ...value, type })} />
      {dated ? <SettingsChoice label="Date" value={value.date} options={DATES} onChange={(date) => onChange({ ...value, date })} /> : null}
      <SettingsChoice label="Status" value={value.status} options={STATUSES} onChange={(status) => onChange({ ...value, status })} />
      <SettingsChoice label="Sort" value={value.sort} options={SORTS} onChange={(sort) => onChange({ ...value, sort })} />
      <p data-filter-on="" className="m-0 flex items-baseline gap-2 text-sm text-text-2">
        <span className="min-w-0 flex-1">{names.length ? `On: ${names.join(", ")}.` : "Nothing is filtered or sorted."}</span>
        {names.length ? (
          <button type="button" data-filter-clear="" onClick={() => onChange(noBriefFilter)} className="wx-btn text-text underline">
            Clear
          </button>
        ) : null}
      </p>
    </>
  );
}
