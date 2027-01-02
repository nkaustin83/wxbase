// What a list is set to, and one group of it, apart from the list itself: a request names a group by it, so it can't wait for the list.
import { z } from "zod";
import { Count, Day, Id, Slug } from "./base";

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
 * Step 2.65, row S5: one whole group of a grouped list, for an act on all of it at once. `set` is what the list is set to, as the app
 * said it in `used`, and `within` is the group's id: the same two the app answers the group's rows by. `saw` is how many it held on the
 * page when the person pressed. A group that has grown since holds things they never saw, so an app leaves those, or refuses and says so.
 * `after` is there on a press for the rest, when an app does so many at a time: the run before it. An act that takes nothing out of the
 * group, like a reminder, tells by it which ones were done.
 */
export const GroupAsk = z
  .strictObject({ set: ListSet, within: Id, saw: Count, after: Id.optional() })
  .refine((g) => g.set.group !== undefined, { path: ["set"], message: "names one group of a list that is not grouped" });
export type GroupAsk = z.infer<typeof GroupAsk>;
