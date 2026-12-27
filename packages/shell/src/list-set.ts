// Step 2.20, rows S5 and S20: what a long list is set to, and how a place's address says it. His order: "What a filter is set to is
// part of the place." So Back, a reload and a link bring it back.
import { DayRange, type ListFilter, ListSet, type RowsPage } from "@wxbase/contracts";

const SET = "set";
/** Letters, numbers and dashes stay as they are. Anything else is written as its bytes, so a name may hold anything. */
const safe = (s: string): string => Array.from(new TextEncoder().encode(s), (b) => (/[A-Za-z0-9-]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `*${b.toString(16).padStart(2, "0")}`)).join("");
const plain = (s: string): string => decodeURIComponent(s.replaceAll("%", "*25").replaceAll("*", "%"));

const isDays = (v: unknown): v is DayRange => !!v && !Array.isArray(v);

/** A set as the address says it: f.stage.open.held for a filter, d.day.2026-12-01. for days, s. for the sort, g. for the group. */
export const setWords = (set: ListSet): string =>
  [
    ...Object.entries(set.filters ?? {}).map(([id, v]) => (isDays(v) ? `d.${id}.${v.from ?? ""}.${v.to ?? ""}` : `f.${id}.${v.map(safe).join(".")}`)),
    ...(set.sort === undefined ? [] : [`s.${set.sort}`]),
    ...(set.group === undefined ? [] : [`g.${set.group}`]),
  ].join("_");

/** The set those words say, or undefined when they say none this reads. An empty one is a set of nothing, which is a person's pick. */
export function setOfWords(words: string): ListSet | undefined {
  try {
    const filters: Record<string, string[] | DayRange> = {};
    const out: ListSet = {};
    for (const part of words.split("_").filter(Boolean)) {
      const [kind, id = "", ...rest] = part.split(".");
      if (kind === "f") filters[id] = rest.map(plain);
      else if (kind === "d") filters[id] = { ...(rest[0] ? { from: rest[0] } : {}), ...(rest[1] ? { to: rest[1] } : {}) };
      else if (kind === "s") out.sort = id;
      else if (kind === "g") out.group = id;
      else return undefined;
    }
    const got = ListSet.safeParse(Object.keys(filters).length ? { ...out, filters } : out);
    return got.success ? got.data : undefined;
  } catch {
    return undefined;
  }
}

export const setInUrl = (url: URL): ListSet | undefined => {
  const words = url.searchParams.get(SET);
  return words === null ? undefined : setOfWords(words);
};
export function putSet(url: URL, set: ListSet | undefined) {
  if (set === undefined) url.searchParams.delete(SET);
  else url.searchParams.set(SET, setWords(set));
}

/** A set with one filter put in, changed, or taken off. */
export function withFilter(set: ListSet, id: string, value: string[] | DayRange | null): ListSet {
  const rest = Object.entries(set.filters ?? {}).filter(([k]) => k !== id);
  const on = value !== null && (Array.isArray(value) ? value.length > 0 : DayRange.safeParse(value).success);
  const next = on ? [...rest, [id, value] as const] : rest;
  return next.length ? { ...set, filters: Object.fromEntries(next) } : without(set, "filters");
}
const without = (set: ListSet, what: keyof ListSet): ListSet => Object.fromEntries(Object.entries(set).filter(([k]) => k !== what));
export const withSort = (set: ListSet, sort: string | null): ListSet => (sort === null ? without(set, "sort") : { ...set, sort });
export const withGroup = (set: ListSet, group: string | null): ListSet => (group === null ? without(set, "group") : { ...set, group });

/** Two sets that ask the same thing, whatever order they were written in. */
export const sameSet = (a: ListSet | undefined, b: ListSet | undefined): boolean => a === b || (!!a && !!b && steady(a) === steady(b));
const steady = (s: ListSet): string => setWords(s).split("_").sort().join("_");

const DAY_WORDS = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const dayWords = (d: string): string => DAY_WORDS.format(new Date(`${d}T00:00:00Z`));
const rangeWords = (r: DayRange): string => (r.from && r.to ? (r.from === r.to ? dayWords(r.from) : `${dayWords(r.from)} to ${dayWords(r.to)}`) : r.from ? `from ${dayWords(r.from)}` : `up to ${dayWords(r.to ?? "")}`);
/** As many names as fit a phone's line, or two and how many more. */
const FITS = 40;
const fewNames = (all: readonly string[]): string => (all.length > 3 && all.join(", ").length > FITS ? `${all.slice(0, 2).join(", ")} and ${all.length - 2} more` : all.join(", "));

/** One thing that is on: its words, and the set without it. */
export type SetPart = { id: string; words: string; without: ListSet };
/** What a filter is set to, in words. */
export const filterWords = (f: ListFilter, value: string[] | DayRange): string =>
  `${f.name}: ${isDays(value) ? rangeWords(value) : fewNames(value.map((v) => ("options" in f ? f.options.find((o) => o.id === v)?.name : undefined) ?? v))}`;
type Offers = Pick<RowsPage, "filters" | "sorts" | "groups">;
/** Everything that is on, in the menu's order. The app's first sort is its own order, so that one is not said. */
export function partsOf(set: ListSet, page: Offers): SetPart[] {
  const sort = page.sorts?.findIndex((s) => s.id === set.sort) ?? -1;
  const group = page.groups?.find((g) => g.id === set.group);
  return [
    ...(page.filters ?? []).flatMap((f) => {
      const value = set.filters?.[f.id];
      return value ? [{ id: f.id, words: filterWords(f, value), without: withFilter(set, f.id, null) }] : [];
    }),
    ...(sort > 0 ? [{ id: "wx-sort", words: page.sorts?.[sort]?.name ?? "", without: withSort(set, null) }] : []),
    ...(group ? [{ id: "wx-group", words: `Grouped by ${group.name.charAt(0).toLowerCase()}${group.name.slice(1)}`, without: withGroup(set, null) }] : []),
  ];
}
/** What was asked for and not used, by its name, so the page never shows it as set. */
export function notUsed(asked: ListSet | undefined, page: RowsPage): string[] {
  if (!asked) return [];
  const name = (all: readonly { id: string; name: string }[] | undefined, id: string) => all?.find((x) => x.id === id)?.name ?? id;
  return [
    ...Object.keys(asked.filters ?? {}).filter((id) => page.used.filters?.[id] === undefined).map((id) => name(page.filters, id)),
    ...(asked.sort !== undefined && page.used.sort !== asked.sort ? [name(page.sorts, asked.sort)] : []),
    ...(asked.group !== undefined && page.used.group !== asked.group ? [name(page.groups, asked.group)] : []),
  ];
}
