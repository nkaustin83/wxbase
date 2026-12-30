import { z } from "zod";
import { Count, Id, Opens, Pointer, Slug, When, Words } from "./base";
import { RunStage } from "./work";

// Step 2.51, release 0.13.0, Part A: a Flow is work that moves through steps the app names. An app sends where each item stood and since
// when, and the page draws it by step or by time, now or as it was. The steps and all words are the app's.

/** How many steps a Flow may have. Under two nothing moves, and past nine no screen has room for a step's name. */
export const FEWEST_STEPS = 2;
export const MOST_STEPS = 9;
/** How many items one answer may hold. Past it, `more` says how many there are and what list holds them. */
export const MOST_FLOW_ITEMS = 500;
/**
 * How many stays one answer may hold, all items together. It is what keeps a Flow small: 500 items may have had 20 stays each, and
 * that is 10,000. An app with more answers from a later time, and says so in `from`.
 */
export const MOST_STAYS = 10_000;

export const FlowStep = z.strictObject({ id: Slug, name: Words });
export type FlowStep = z.infer<typeof FlowStep>;

/**
 * One stay of an item: the step it came to, and when. Or that where it was from then on is not known, with why, in the app's words. A
 * stay ends when the next one begins. `stage` says how the work itself stands there, in the one list of stages, row A14, so what needs a
 * person stands out.
 */
export const Stay = z.union([z.strictObject({ from: When, step: Slug, stage: RunStage.optional() }), z.strictObject({ from: When, notKept: Words })], {
  error: "a stay has the time it began and one of two: its step, or notKept with the reason",
});
export type Stay = z.infer<typeof Stay>;
export const keptStay = (s: Stay): s is Extract<Stay, { step: string }> => "step" in s;

export const FlowItem = z.strictObject({
  id: Id,
  label: Words,
  line: Words.optional(),
  /** The same as `line`, said in full. Step 2.49. */
  detail: Words.optional(),
  /** A record, a page, or an address outside, as a row's. A run is a record of type run. */
  opens: Opens.optional(),
  /** Oldest first. The last one is where it stands now, so no second field can say otherwise. */
  stays: z.array(Stay).min(1, "an item has at least the stay it is in now"),
});
export type FlowItem = z.infer<typeof FlowItem>;

/** What the page asks. `from`: how far back the person looks. Left out, the app says how far back it answers. */
export const FlowAsk = z.strictObject({ flow: Pointer, from: When.optional() });
export type FlowAsk = z.infer<typeof FlowAsk>;

/**
 * A Flow: every item with every stay since `from`. So a play back asks the app nothing more.
 *
 * An item's first stay is the one that was in force at `from`, though it began before then. Without it, an item that has not moved since
 * would seem to have come in at its next step. `staysSince` cuts a longer past to this rule.
 */
export const Flow = z
  .strictObject({
    steps: z.array(FlowStep).min(FEWEST_STEPS, "a Flow has at least two steps").max(MOST_STEPS, `a Flow has ${MOST_STEPS} steps at most`),
    items: z.array(FlowItem).max(MOST_FLOW_ITEMS, `a Flow holds ${MOST_FLOW_ITEMS} items at most. The rest are counted in more, with the list that holds them`),
    /** Every item there is, when some are left out, and the list that holds them all. */
    more: z.strictObject({ count: Count, opens: Opens }).optional(),
    /** How far back this answer reaches. */
    from: When,
    /** When it was read. On the page this is now. */
    at: When,
  })
  .superRefine((flow, ctx) => {
    const fault = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    const steps = new Set<string>();
    const names = new Set<string>();
    flow.steps.forEach((s, i) => {
      if (steps.has(s.id) || names.has(s.name)) fault(["steps", i], `two steps are both called ${steps.has(s.id) ? s.id : s.name}`);
      steps.add(s.id);
      names.add(s.name);
    });
    const from = Date.parse(flow.from);
    const at = Date.parse(flow.at);
    if (from > at) fault(["from"], "a Flow reaches back from when it was read, and not forward");
    const ids = new Set<string>();
    let stays = 0;
    flow.items.forEach((item, i) => {
      if (ids.has(item.id)) fault(["items", i, "id"], `two items are both ${item.id}`);
      ids.add(item.id);
      stays += item.stays.length;
      let before = -Infinity;
      item.stays.forEach((s, k) => {
        const began = Date.parse(s.from);
        if (began <= before) fault(["items", i, "stays", k, "from"], "stays go from the oldest to the newest, each at its own time");
        if (began > at) fault(["items", i, "stays", k, "from"], "a stay cannot begin after the Flow was read");
        if (k > 0 && began <= from) fault(["items", i, "stays", k, "from"], "only an item's first stay may begin before from: the one that was in force then. staysSince cuts the rest");
        if (keptStay(s) && !steps.has(s.step)) fault(["items", i, "stays", k, "step"], `this Flow has no step called ${s.step}`);
        before = began;
      });
      const last = item.stays.at(-1);
      if (last && !keptStay(last)) fault(["items", i, "stays", item.stays.length - 1], "an item's last stay is where it stands now, so it names a step");
    });
    if (stays > MOST_STAYS) fault(["items"], `a Flow holds ${MOST_STAYS} stays at most, and this one has ${stays}. Answer from a later time, and say so in from`);
  });
export type Flow = z.infer<typeof Flow>;

/** An item's stays since a time: the one that was in force then, though it began before, and each one after. For an app that keeps more. */
export function staysSince(stays: readonly Stay[], from: string): Stay[] {
  const t = Date.parse(from);
  const first = stays.findLastIndex((s) => Date.parse(s.from) <= t);
  return stays.slice(Math.max(0, first));
}
