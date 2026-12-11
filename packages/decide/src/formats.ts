// The two files every app's lane reads: its questions and its lines. Row J1: each app keeps its own pair.
// A person writes both. A model never does, and the calibration run never writes the lines file.
import { Band, Slug, Words } from "@wxbase/contracts";
import { z } from "zod";

/** A probability or a confidence, from 0 to 1. */
export const Share = z.number().min(0).max(1);

/**
 * One question, as a person wrote it. Jev answers a yes or no, or a pick from a list.
 * Jev also scores on levels. No worked example shows that call's shape, so it waits until a port needs it.
 */
export const Question = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("yes-no"), question: Words, yes: Words, no: Words }),
  z.strictObject({
    type: z.literal("pick"),
    question: Words,
    options: z.record(Slug, Words).refine((o) => Object.keys(o).length >= 2 && Object.keys(o).length <= 255, "a pick has 2 to 255 options"),
  }),
]);
export type Question = z.infer<typeof Question>;

/** The answers a question can have: yes and no, or the keys of its options. */
export const answersOf = (q: Question): string[] => (q.type === "yes-no" ? ["yes", "no"] : Object.keys(q.options));

/** What the app does for one answer. A person writes the sentence once. Jev only picks. Row J4 reads the action. */
export const AnswerCall = z.strictObject({ says: Words, action: Slug });

/** One job: one question, the call for each answer, and what the screen shows with no model. */
export const Job = z
  .strictObject({
    about: Words,
    question: Question,
    calls: z.record(z.string(), AnswerCall),
    /** Row J10: the job's floor, the screen as it works with every model off. */
    floor: z.strictObject({ says: Words, band: z.enum(["likely", "unsure"]) }),
  })
  .superRefine((j, ctx) => {
    const want = answersOf(j.question).sort();
    const have = Object.keys(j.calls).sort();
    if (want.join() !== have.join()) ctx.addIssue({ code: "custom", path: ["calls"], message: `every answer needs its call: ${want.join(", ")}` });
  });
export type Job = z.infer<typeof Job>;

export const QuestionsFile = z.strictObject({
  /** The house rule every question carries. */
  rules: Words,
  jobs: z.record(Slug, Job),
});
export type QuestionsFile = z.infer<typeof QuestionsFile>;

/** A line: the probability and the confidence a pick must both reach. */
export const Line = z.strictObject({ p: Share, confidence: Share });
export type Line = z.infer<typeof Line>;

/** Where a line's numbers came from. Improvements 1 and 5: the model that answered, and the questions and cases it answered. */
export const LineEvidence = z.strictObject({
  report: Words,
  model: Words,
  questions: z.string().regex(/^[0-9a-f]{64}$/, "a fingerprint of the questions"),
  cases: z.int().nonnegative(),
});
export type LineEvidence = z.infer<typeof LineEvidence>;

/** Two lines per job, from the Jev scoping brief. The file line is optional. Nate signs both. */
export const JobLines = z
  .strictObject({
    call: Line.nullable(),
    file: Line.nullable(),
    evidence: LineEvidence.nullable(),
    signed: z.strictObject({ by: Words, on: z.iso.date() }).nullable(),
  })
  .superRefine((l, ctx) => {
    if ((l.call || l.file) && !l.evidence) ctx.addIssue({ code: "custom", path: ["evidence"], message: "a line with no evidence is refused" });
    if (l.file && !l.call) ctx.addIssue({ code: "custom", path: ["file"], message: "a file line needs a call line under it" });
    if (l.file && l.call && (l.file.p < l.call.p || l.file.confidence < l.call.confidence)) {
      ctx.addIssue({ code: "custom", path: ["file"], message: "the file line sits at or above the call line" });
    }
    if (l.signed && !l.call) ctx.addIssue({ code: "custom", path: ["signed"], message: "a signature needs a line to sign" });
  });
export type JobLines = z.infer<typeof JobLines>;

/** Who set a number, and when. */
const SetBy = z.strictObject({ by: Words, on: z.iso.date() });

/**
 * One number that guards the lines. Nate's answer to lane-unset-numbers: "Unset is its own state. Never a zero and never
 * a default." A number is unset, or it is set with who signed it and when. A null, a bare value, or a set number with no
 * signature is refused.
 */
const numberOf = <T extends z.ZodType>(value: T) =>
  z.discriminatedUnion("state", [z.strictObject({ state: z.literal("unset") }), z.strictObject({ state: z.literal("set"), value, signed: SetBy })]);

/**
 * The four numbers that guard the lines. Each app sets its own in its Jev session. Until then: an unset number that
 * guards a gate keeps it closed, and an unset number that warns makes the warning loud.
 */
export const LaneRules = z.strictObject({
  /** Improvement 6: the cases a line needs before it can be signed. More for a file line. */
  minCases: numberOf(
    z.strictObject({ call: z.int().positive(), file: z.int().positive() }).refine((c) => c.file >= c.call, { message: "a file line needs at least as many cases as a call line", path: ["file"] }),
  ),
  /** Row J7: past this share of filed picks undone, the file line closes itself. */
  undoLimit: numberOf(Share),
  /** Row J7: how many of the latest filed picks the undo rate is read over. The failure rate reads the same window of calls. */
  window: numberOf(z.int().positive()),
  /** Improvement 7: past this share of calls failing to a floor, the owner's one card counts them. */
  floorLimit: numberOf(Share),
});
export type LaneRules = z.infer<typeof LaneRules>;
export type LaneRule = LaneRules[keyof LaneRules];
const ruleNames = ["minCases", "undoLimit", "window", "floorLimit"] as const;

export const LinesFile = z
  .strictObject({
    /** Who signs. The only one who can reopen a closed file line. */
    owner: Words,
    /** The model every line here was measured on. It must be the pinned one. */
    model: Words,
    rules: LaneRules,
    jobs: z.record(Slug, JobLines),
  })
  .superRefine((f, ctx) => {
    for (const name of ruleNames) {
      const n = f.rules[name];
      if (n.state === "set" && n.signed.by !== f.owner) ctx.addIssue({ code: "custom", path: ["rules", name, "signed", "by"], message: `only ${f.owner} sets a number` });
    }
  });
export type LinesFile = z.infer<typeof LinesFile>;

/** Why a job returned its floor. Only the last three are failures. The first two are the lane working as designed. */
export const FloorReason = z.enum(["off", "line-closed", "gateway", "missing-number", "not-pinned"]);
export type FloorReason = z.infer<typeof FloorReason>;
export const failures: readonly FloorReason[] = ["gateway", "missing-number", "not-pinned"];

export { Band };
