// Long lists, step 2.20, row S5. His order, Dec 26: "The app does the filtering, not the page." The page asks for one page of rows,
// and names the filters, the sort and the group. The app answers the rows, what it really used, and how many there are.
import { z } from "zod";
import { Count, Day, Id, Opens, Pointer, Slug, Words } from "./base";
import { RunStage } from "./work";

/** A first day, a last day, or both. Each is in it. */
export const DayRange = z
  .strictObject({ from: Day.optional(), to: Day.optional() })
  .refine((r) => r.from !== undefined || r.to !== undefined, "names a first day, a last day, or both")
  .refine((r) => r.from === undefined || r.to === undefined || r.from <= r.to, "its first day comes before its last");
export type DayRange = z.infer<typeof DayRange>;

/** What a list is set to. A filter is named by its id. An empty one is a person's own pick: no filter, no sort and no group. */
export const ListSet = z.strictObject({
  filters: z.record(Slug, z.union([z.array(z.string().min(1)).min(1, "a filter that is on names at least one"), DayRange])).optional(),
  sort: Slug.optional(),
  group: Slug.optional(),
});
export type ListSet = z.infer<typeof ListSet>;

/**
 * What the page asks. With no `set`, the app uses its own start, which may have a filter on. `after` is the `next` of the page before
 * it. `within` asks for the rows of one group, by its id, once the list is grouped.
 */
export const RowsAsk = z
  .strictObject({ list: Pointer, per: z.int().min(1).max(500), after: z.string().min(1).optional(), set: ListSet.optional(), within: Id.optional() })
  .refine((a) => a.within === undefined || a.set?.group !== undefined, { path: ["within"], message: "asks for one group of a list that is not grouped" });
export type RowsAsk = z.infer<typeof RowsAsk>;

const choice = { id: Slug, name: Words };
const Choice = z.strictObject(choice);
/** Something the list can be filtered by: a few choices, one at a time or many, or days. */
export const ListFilter = z.union([
  z.strictObject({ ...choice, options: z.array(z.strictObject({ id: z.string().min(1), name: Words })).min(1, "a filter has at least one choice"), many: z.literal(true).optional() }),
  z.strictObject({ ...choice, dates: z.literal(true) }),
]);
export type ListFilter = z.infer<typeof ListFilter>;

/**
 * One row. `id` is its own in this list, so two of one name are two rows. `line` is a second line, to tell them apart. `stage` is
 * where it stands, in the words a Run wears, row A14. `under` is the group it sits under, when the list is grouped. Step 2.49: `detail`
 * says the second line in full.
 */
export const ListRow = z.strictObject({
  id: Id,
  label: Words,
  value: z.string(),
  line: Words.optional(),
  detail: Words.optional(),
  stage: RunStage.optional(),
  under: z.strictObject({ id: Id, name: Words }).optional(),
  opens: Opens,
});
export type ListRow = z.infer<typeof ListRow>;

/** One group of a grouped list, and how many rows it holds. */
export const ListPart = z.strictObject({ id: Id, name: Words, count: Count });
export type ListPart = z.infer<typeof ListPart>;

const twice = (ids: readonly string[]): string | undefined => ids.find((id, i) => ids.indexOf(id) !== i);

/**
 * What the app answers. `used` is what it really used, so the page never shows a filter that did nothing. `next` is where the next
 * page picks up. `filters`, `sorts` and `groups` are what a person may pick from. `parts` is every group of a grouped list, each with
 * its count: they show folded, or open when every row of every group fits on one page, and one that is open asks for its rows with
 * `within`, unless each of them came with the page, by its `under`. With no `parts`, the page draws the groups of
 * the rows it has, and says so. `many` says that something can be done to several rows at once, so a row can be ticked.
 */
export const RowsPage = z
  .strictObject({
    rows: z.array(ListRow),
    used: ListSet,
    count: Count,
    next: z.string().min(1).optional(),
    filters: z.array(ListFilter).optional(),
    sorts: z.array(Choice).optional(),
    groups: z.array(Choice).optional(),
    parts: z.array(ListPart).optional(),
    many: z.literal(true).optional(),
  })
  .superRefine((p, ctx) => {
    const no = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    const again = twice(p.rows.map((r) => r.id));
    if (again !== undefined) no("rows", `row ${again} is there twice`);
    const part = twice((p.parts ?? []).map((g) => g.id));
    if (part !== undefined) no("parts", `group ${part} is there twice`);
    if (p.parts && p.used.group === undefined) no("parts", "names the groups of a list that is not grouped");
    if (typeof p.count === "number" && p.count < p.rows.length) no("count", `counts ${p.count} and has sent ${p.rows.length}`);
    for (const [id, set] of Object.entries(p.used.filters ?? {})) {
      const f = p.filters?.find((x) => x.id === id);
      if (!f) no("used", `used ${id}, which is not one of its filters`);
      else if ("dates" in f === Array.isArray(set)) no("used", `used ${id} as another kind of filter`);
    }
    if (p.used.sort !== undefined && !p.sorts?.some((s) => s.id === p.used.sort)) no("used", `used ${p.used.sort}, which is not one of its sorts`);
    if (p.used.group !== undefined && !p.groups?.some((g) => g.id === p.used.group)) no("used", `used ${p.used.group}, which is not one of its groups`);
  });
export type RowsPage = z.infer<typeof RowsPage>;

/** Step 2.20, planning's change C1: what an app says has changed. A list is named by its own pointer. */
export type Changed = "feed" | "glance" | { list: Pointer } | { flow: Pointer };
