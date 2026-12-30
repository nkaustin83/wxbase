import { z } from "zod";
import { Action } from "./action";
import { Pointer } from "./base";
import { Feed, Glance } from "./feed";
import { Flow, FlowAsk } from "./flow";
import { RowsAsk, RowsPage } from "./list";
import { Heard } from "./talk";
import { EntityView, HistoryEntry, Run } from "./work";

// Step 2.53, row P6: one read for a page's first paint. The base gathers what a page asks for in one moment and asks for it once, where the
// app has `open`. The ask names each part, so an app needs to know nothing of which place shows what.

/** What a page asks for at once. A part that is not named is not wanted. */
export const PageAsk = z.strictObject({
  feed: z.literal(true).optional(),
  glance: z.literal(true).optional(),
  heard: z.literal(true).optional(),
  runs: z.literal(true).optional(),
  /** A record, its own history, and what can be done to it. */
  record: Pointer.optional(),
  /** One thing's view and no more, like a list that is read whole. */
  view: Pointer.optional(),
  rows: RowsAsk.optional(),
  flow: FlowAsk.optional(),
});
export type PageAsk = z.infer<typeof PageAsk>;

/** The answer. A part that is left out is asked for on its own, as it is in an app with no `open`. */
export const PageRead = z.object({
  feed: Feed.optional(),
  glance: z.array(Glance).optional(),
  heard: Heard.optional(),
  runs: z.array(Run).optional(),
  record: z.object({ view: EntityView, history: z.array(HistoryEntry), actions: z.array(Action) }).optional(),
  view: EntityView.optional(),
  rows: RowsPage.optional(),
  flow: Flow.optional(),
});
export type PageRead = z.infer<typeof PageRead>;
