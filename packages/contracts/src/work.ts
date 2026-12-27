// Work as it runs, what it made, and the trail it leaves.
import { z } from "zod";
import { Act, Change, Proposal, TakeBack } from "./action";
import { Actor, Address, Evidence, Id, Ref, Row, sameActor, Sentence, Slug, When, Words } from "./base";

/** Where a piece of work is. Row A4, as answered Dec 4. Running and stopped belong to the run, row A14. */
export const WorkState = z.enum(["draft", "ready", "finished"]);
export type WorkState = z.infer<typeof WorkState>;

/** What has really happened in the world because of it. Pending: it has left, and nobody has confirmed it arrived. */
export const EffectState = z.enum(["none", "pending", "happened", "partly", "failed", "undone"]);
export type EffectState = z.infer<typeof EffectState>;

/** Row A4: a draft, a run, and what really happened stay separate. A draft has made nothing happen. */
export const Work = z
  .object({ id: Id, title: Words, work: WorkState, effect: EffectState, run: Id.optional() })
  .superRefine((w, ctx) => {
    if (w.work === "draft" && w.effect !== "none") {
      ctx.addIssue({ code: "custom", path: ["effect"], message: "a draft has not happened yet" });
    }
  });
export type Work = z.infer<typeof Work>;

/** Where a job is. Every job says it in these words. Row A14. */
export const RunStage = z.enum(["queued", "working", "needs-you", "stuck", "done", "failed", "cancelled"]);
export type RunStage = z.infer<typeof RunStage>;

/** What went wrong with a run. The lab plays each one. Row A6. Its name differs from where a job is, row A14. */
export const RunTrouble = z.discriminatedUnion("trouble", [
  z.object({ trouble: z.literal("none") }),
  z.object({ trouble: z.literal("stale"), source: Words, asOf: When }),
  z.object({ trouble: z.literal("interrupted"), atStep: z.int().nonnegative(), canResume: z.boolean() }),
  z.object({
    trouble: z.literal("partly-failed"),
    label: Words,
    done: z.int().nonnegative(),
    failed: z.int().positive(),
    why: Words,
    /** What is safe and kept, said plainly. */
    kept: Words,
  }),
]);
export type RunTrouble = z.infer<typeof RunTrouble>;

/** One run of a job: where it is, and what went wrong with it, side by side. Rows A14 and A6. */
export const Run = z.object({
  id: Id,
  title: Sentence,
  /** Step 2.24: a second line under its name in a list, like the feature it works on. */
  line: Words.optional(),
  /** Step 2.24: when the app last heard from it. The page says how long ago that is, and keeps it true. */
  heard: When.optional(),
  stage: RunStage,
  trouble: RunTrouble,
  /**
   * Step 1.90, row A4, Lines' door 28: what really happened because of it, as things stand now. An act's own result says it
   * to the page that made the act, and no other page has that result. So a run opened from the list, or after a reload, says
   * it here. Left out, the Work pane says nothing of it, since a guess would be a claim.
   */
  effect: EffectState.optional(),
});
export type Run = z.infer<typeof Run>;

/** One event in a run's numbered stream. Every long job sends the same events. Row A14. */
export const ProgressEvent = z.object({
  run: Id,
  seq: z.int().nonnegative(),
  at: When,
  stage: RunStage,
  says: Sentence,
  partial: z.object({ done: z.int().nonnegative(), total: z.int().nonnegative().optional(), failed: z.int().nonnegative() }).optional(),
});
export type ProgressEvent = z.infer<typeof ProgressEvent>;

/** A run's events in order: one run, numbered from 0 with no gap, so a lost event shows after a reload. Rows A14 and A6. */
export const ProgressStream = z.array(ProgressEvent).superRefine((events, ctx) => {
  events.forEach((e, i) => {
    if (e.run !== events[0]?.run) ctx.addIssue({ code: "custom", path: [i, "run"], message: "a stream holds one run" });
    if (e.seq !== i) ctx.addIssue({ code: "custom", path: [i, "seq"], message: `event ${i} is numbered ${e.seq}, so one is missing or out of order` });
  });
});
export type ProgressStream = z.infer<typeof ProgressStream>;

/** One step of a run, as the work pane's Progress list shows it. */
export const Step = z.object({ says: Sentence, state: z.enum(["waiting", "running", "done", "failed", "skipped"]) });
export type Step = z.infer<typeof Step>;

export const Progress = z.object({ steps: z.array(Step).min(1, "progress has at least one step") });
export type Progress = z.infer<typeof Progress>;

/** What a run came back with: what it says, what it was built from, what it assumed, what it changed, and what really happened. Row A5. */
export const Result = z.object({
  says: Sentence,
  evidence: z.array(Evidence).min(1, "a result shows what it was built from"),
  assumptions: z.array(Words),
  changes: z.array(Change),
  effect: EffectState,
});
export type Result = z.infer<typeof Result>;

/**
 * What the seam's act gives back. Done, with its run and what came back. Asked first, with a proposal waiting for
 * a person's yes, row J4. Or refused, with the reason in plain words.
 */
export const Outcome = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("done"), run: Id, result: Result }),
  z.object({ outcome: z.literal("asks"), proposal: Proposal }),
  z.object({ outcome: z.literal("refused"), why: Words }),
]);
export type Outcome = z.infer<typeof Outcome>;

/** How a piece of work looked at one moment. */
export const Snapshot = z.discriminatedUnion("kind", [
  /** Nothing existed yet. */
  z.object({ kind: z.literal("empty"), says: Words }),
  z.object({ kind: z.literal("text"), text: z.string() }),
  z.object({ kind: z.literal("image"), src: z.string().min(1), alt: Words }),
  z.object({ kind: z.literal("file"), name: Words, ref: Ref.optional() }),
  /**
   * Step 1.60, Lines' door 22: a link out, such as the pull request a yes became. Its words, and the web page it opens,
   * in a new tab. Row A5: an outside address is the fallback, so a record of our own is a file with its ref.
   */
  z.object({ kind: z.literal("link"), label: Words, address: Address }),
]);
export type Snapshot = z.infer<typeof Snapshot>;

/** Row W1: an Output holds a start and a finish, each one a preview that can open in place. */
export const Output = z.object({ id: Id, title: Words, at: When, start: Snapshot, finish: Snapshot });
export type Output = z.infer<typeof Output>;

/**
 * One line of the trail. Row S7b, as amended Dec 4.
 * Who did it, from the one list of actors. What they did. The run it was part of. The act, a request with its caller,
 * when it changed something. How to take it back. When the line is an act, the one who did it is its caller.
 * Step 2.26: the Work pane shows Undo beside a line that has its `act` and a `takeBack` of undo. Once it is undone, answer that
 * line with a `takeBack` of none, and put the line that says so on the same run.
 */
export const HistoryEntry = z
  .object({ id: Id, at: When, who: Actor, did: Sentence, run: Id.optional(), act: Act.optional(), takeBack: TakeBack })
  .superRefine((h, ctx) => {
    if (h.act && !sameActor(h.act.caller.who, h.who)) {
      ctx.addIssue({ code: "custom", path: ["act", "caller", "who"], message: "an act's line names its caller as the one who did it" });
    }
  });
export type HistoryEntry = z.infer<typeof HistoryEntry>;

/** A short label on a view, like "Overdue". Its tone, if any, is one of the four that are not the blue. Row L7. */
export const Badge = z.object({ label: Words, tone: z.enum(["info", "good", "caution", "failure"]).optional() });
export type Badge = z.infer<typeof Badge>;

/** Where a picture comes from: a path on the app's own server, like /pictures/42, or a page address with https. */
export const isPictureSource = (s: string): boolean => /^\/(?![/\\])/.test(s) || /^https:\/\/[^/\s]/i.test(s);

/**
 * Step 2.21: a picture or a drawing on a view. alt says what it shows, for someone who can't see it, and the page says it too
 * when the picture doesn't load. says is a line under it. wide and tall are its own size, so the page keeps its room while it
 * loads. The app says who may see one: it gives heldBack, in its own words, in place of one this person may not see. Its
 * server checks that again when the page asks for the picture, since an address can be passed on.
 * Never pass on an address an agent wrote: the page would ask that host for it, and so tell it that a person is reading.
 */
export const Picture = z.union([
  z.strictObject({
    src: z.string().refine(isPictureSource, "a picture comes from the app's own server, or from an https address"),
    alt: Words,
    says: Words.optional(),
    wide: z.number().int().positive().optional(),
    tall: z.number().int().positive().optional(),
  }),
  z.strictObject({ heldBack: Words }),
]);
export type Picture = z.infer<typeof Picture>;

/**
 * A group on a view. Every row opens what it names. Row S5. Step 2.21: a section may hold long words too, such as a report,
 * and pictures. text is drawn whole, with its paragraphs, lists, code and text drawings, and it is never markup that runs.
 */
export const Section = z
  .object({ label: Words.optional(), rows: z.array(Row), text: z.string().regex(/\S/, "long words cannot be empty").optional(), pictures: z.array(Picture).optional() })
  .refine((s) => s.rows.length > 0 || s.text !== undefined || !!s.pictures?.length, { path: ["rows"], message: "a section has at least one row, words, or a picture" });
export type Section = z.infer<typeof Section>;

/**
 * What a float shows when a row or a figure is opened. Rows S5 and S2.
 * The crumb is the way here, outermost first, and each step of it opens too. Actions are the ids of what can be done from here.
 */
export const EntityView = z.object({
  ref: Ref,
  title: Words,
  /**
   * Step 2.21: plain facts with nothing behind them to open, said in words under the title, like "On main, by Opus. It took
   * 42 minutes." Every row still opens something. Nate's pick, Dec 26: "A. No. Say it in words under the title".
   */
  says: Words.optional(),
  crumb: z.array(Ref),
  work: WorkState.optional(),
  badges: z.array(Badge),
  sections: z.array(Section),
  /**
   * Step 2.20: what the page says where its history would be when it has none, in the app's own words. False for a thing that has no
   * history at all, like a list, and then nothing stands there. With neither, the base says that nothing has happened to it yet.
   */
  history: z.union([z.strictObject({ none: Words }), z.literal(false)]).optional(),
  actions: z.array(Id),
  evidence: z.array(Evidence).min(1, "a view shows its evidence"),
});
export type EntityView = z.infer<typeof EntityView>;

/**
 * One use of the app. Kept on the device and sent nowhere. Row S10. From step 1.19, the Brief's presses too: Do this
 * first, Later, and Done, and their ways back, Put it back and Undo. A press taken back does not count toward what the
 * app learns.
 */
export const UsageEvent = z.object({ at: When, app: Slug, did: z.enum(["open", "pin", "unpin", "act", "first", "later", "done", "back", "undo"]), target: Ref });
export type UsageEvent = z.infer<typeof UsageEvent>;
