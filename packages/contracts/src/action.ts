// What the app can do, who asks for it, and how a change is proposed and reviewed.
import { z } from "zod";
import { Actor, Id, Pointer, Ref, sameActor, Sentence, Slug, When, Words } from "./base";
import { GroupAsk } from "./list-set";

/**
 * What an action reaches. Row J4, as amended Dec 4.
 * Nothing: it only opens or reads. Inside: only this app's own records. Outside: anything beyond them, like an email sent or a payment made.
 */
export const Effect = z.discriminatedUnion("reach", [
  z.object({ reach: z.literal("nothing") }),
  z.object({ reach: z.literal("inside") }),
  z.object({ reach: z.literal("outside"), what: Words }),
]);
export type Effect = z.infer<typeof Effect>;

/**
 * Whether an action can be taken back, and how. Row J4, as amended Dec 4.
 * Undo puts it back as it was. Compensate makes up for it, like a refund or a correction. Compensate is not Undo.
 */
export const TakeBack = z.discriminatedUnion("way", [
  z.object({ way: z.literal("undo"), how: Words }),
  z.object({ way: z.literal("compensate"), how: Words }),
  z.object({ way: z.literal("none") }),
]);
export type TakeBack = z.infer<typeof TakeBack>;

/**
 * Step 2.22: one thing a person fills in before an action runs. Words, in one line or in several, or one pick from a short list.
 * `id` is its name in the request's inputs. `more` is a line under its label, when the label is not enough.
 */
const field = { id: Slug, label: Words, more: Words.optional(), required: z.literal(true).optional() };
export const FormField = z.discriminatedUnion("kind", [
  z.object({ ...field, kind: z.literal("words"), long: z.literal(true).optional(), starts: z.string().optional() }),
  z.object({ ...field, kind: z.literal("pick"), choices: z.array(z.object({ id: Id, label: Words })).min(2, "a pick has at least two choices"), starts: Id.optional() }),
]);
export type FormField = z.infer<typeof FormField>;

/** Step 2.22, rows J4 and S7a: a few fields before an action runs, like what to change before work is sent back. */
export const Form = z
  .object({ says: Words.optional(), fields: z.array(FormField).min(1, "a form has at least one field").max(5, "a form is a few fields, at most five") })
  .superRefine((f, ctx) => {
    f.fields.forEach((x, i) => {
      if (f.fields.findIndex((y) => y.id === x.id) !== i) ctx.addIssue({ code: "custom", path: ["fields", i, "id"], message: `field ${x.id} is there twice` });
      if (x.kind === "pick" && x.starts !== undefined && !x.choices.some((c) => c.id === x.starts)) ctx.addIssue({ code: "custom", path: ["fields", i, "starts"], message: `${x.starts} is not one of its choices` });
    });
  });
export type Form = z.infer<typeof Form>;

/**
 * What is wrong with what was filled in: the first field that does not fit, and the words to say. Null when it all fits. The
 * page asks it before it sends, and the app's server asks it again, since what a page sends is never proof.
 */
export function formProblem(form: Form | undefined, inputs: Readonly<Record<string, unknown>>): { field: string; says: string } | null {
  for (const f of form?.fields ?? []) {
    const v = inputs[f.id];
    const empty = v === undefined || (typeof v === "string" && !v.trim());
    if (empty && !f.required) continue;
    if (f.kind === "pick" && !(typeof v === "string" && f.choices.some((c) => c.id === v))) return { field: f.id, says: `Pick one for "${f.label}" first.` };
    if (f.kind === "words" && (empty || typeof v !== "string")) return { field: f.id, says: `"${f.label}" is empty. Fill it in first.` };
  }
  return null;
}

/** One thing the app can do. It says what it reaches, whether it can be taken back, and what a person fills in first, if anything. */
export const Action = z.object({ id: Id, verb: Words, effect: Effect, takeBack: TakeBack, form: Form.optional() });
export type Action = z.infer<typeof Action>;

/** Row J4: an action that reaches something and has no way back is destructive. There is no separate word for it. */
export const isDestructive = (a: Action): boolean => a.effect.reach !== "nothing" && a.takeBack.way === "none";

/** Row J4: what never happens without a person's yes. An outside effect, or a change with no Undo. Compensate is not Undo. */
export const needsYes = (a: Action): boolean =>
  a.effect.reach === "outside" || (a.effect.reach !== "nothing" && a.takeBack.way !== "undo");

/** Where the caller is. */
export const Surface = z.enum(["web", "desktop", "phone", "slack", "teams", "mcp", "cli"]);
export type Surface = z.infer<typeof Surface>;

/** How the caller asked. */
export const How = z.enum(["click", "bulk", "ask", "rule"]);
export type How = z.infer<typeof How>;

/**
 * Who is asking, how, and where. Row A2, as amended Dec 4: it rides beside the request, never inside it.
 * The person and their role are here, and so is the surface. Row A15: one place, not two. Step 2.11: it is who is asking, as
 * on every other call, with how and where beside it. So it names the project too, when the app has more than one.
 */
export const Caller = z.object({ who: Actor, project: Id.optional(), how: How, where: Surface }).superRefine((c, ctx) => {
  if (c.who.kind === "model") ctx.addIssue({ code: "custom", path: ["who"], message: "a model never writes, so it never calls an action" });
});
export type Caller = z.infer<typeof Caller>;

/** Row J4, as amended Dec 4: a click by a person is a person saying yes. A rule or the agent is not. */
export const saysYes = (c: Caller): boolean => c.who.kind === "person" && c.how === "click";

/**
 * Row J4: the act asks first when the action needs a yes and the caller has not given one. And Nate's answer on
 * eve-pick-waits, Dec 8: "A generated pick is a proposal. It is never filed without my yes, with Undo or without." So a
 * pick a generative model made asks first for every action.
 */
export const asksFirst = (a: Action, c: Caller, generated = false): boolean => generated || (needsYes(a) && !saysYes(c));

/** A file or a paste put in front of the agent. */
export const Attachment = z.object({ id: Id, name: Words, kind: Slug });
export type Attachment = z.infer<typeof Attachment>;

/**
 * What the agent is looking at. Row A15: everything here shows as a chip, and removing a chip removes it from the next ask.
 * So every piece has words. Who is asking, and where, belongs to the caller. One place, not two, so a person or a surface here fails.
 */
export const Context = z.strictObject({
  app: Slug,
  /** Where the person is, outermost first, like a project and then a venue. */
  scope: z.array(Ref),
  /** The selected rows, and whatever is in the tray. */
  selection: z.array(Ref),
  attachments: z.array(Attachment),
});
export type Context = z.infer<typeof Context>;

/**
 * The one request every caller makes: a click, a bulk edit, or a plain English ask. Row A2.
 * It names no caller, and its targets carry no words, so two callers make the same request for the same intent.
 * A caller inside it fails. The caller rides beside it, in the act. Step 2.65: `group` is one whole group of a list, for a press on the
 * button beside its name. The list is then the one target, since the page has not read every row of the group and names none of them.
 */
export const Request = z
  .strictObject({
    action: Id,
    targets: z.array(Pointer).min(1, "a request names at least one target"),
    inputs: z.record(z.string(), z.unknown()),
    group: GroupAsk.optional(),
  })
  .refine((r) => !r.group || r.targets.length === 1, { path: ["targets"], message: "an act on a whole group names its list, and nothing else" });
export type Request = z.infer<typeof Request>;

/**
 * What the seam's act receives: the request, and beside it the caller. The caller is never optional. Row A2.
 * `generated` marks a request a generative model picked from the person's words, like eve in the lab. It always asks
 * first, row J4. A click is the person's own pick, so a click marked generated fails.
 */
export const Act = z
  .strictObject({ request: Request, caller: Caller, generated: z.literal(true).optional() })
  .superRefine((a, ctx) => {
    if (a.generated && a.caller.how === "click") ctx.addIssue({ code: "custom", path: ["generated"], message: "a click is the person's own pick, never a generated one" });
  });
export type Act = z.infer<typeof Act>;

/** One field a proposal changes, on which record, from what to what. Row A3. */
export const Change = z.object({ record: Ref, field: Words, from: z.string(), to: z.string() });
export type Change = z.infer<typeof Change>;

const touches = z.array(Ref);

/**
 * Something a change causes, and the records it touches. Row A3, as amended Dec 4.
 * A warning and a block are never inside a fold. Row F4. A block says what clears it, and the verb waits until it is cleared.
 */
export const Consequence = z.discriminatedUnion("level", [
  z.object({ level: z.literal("info"), says: Sentence, touches }),
  z.object({ level: z.literal("warn"), says: Sentence, touches }),
  z.object({
    level: z.literal("block"),
    says: Sentence,
    touches,
    clears: z.string({ error: "a block says what clears it" }).trim().min(1, "a block says what clears it"),
  }),
]);
export type Consequence = z.infer<typeof Consequence>;

/**
 * Proofing. Row S7c: one person drafts something, another approves or rejects it.
 * Nobody approves or rejects their own draft.
 */
export const Review = z
  .discriminatedUnion("state", [
    z.object({ state: z.literal("waiting"), draftedBy: Actor, at: When }),
    z.object({ state: z.literal("approved"), draftedBy: Actor, decidedBy: Actor, at: When }),
    z.object({ state: z.literal("rejected"), draftedBy: Actor, decidedBy: Actor, at: When, why: Words.optional() }),
  ])
  .superRefine((r, ctx) => {
    if (r.state !== "waiting" && sameActor(r.decidedBy, r.draftedBy)) {
      ctx.addIssue({ code: "custom", path: ["decidedBy"], message: "nobody reviews their own draft" });
    }
  });
export type Review = z.infer<typeof Review>;

/**
 * What the app is about to do, before it does it: what changes, what it causes, and how to take it back. Rows A3 and S7c.
 * Who proposed it is in the review.
 */
export const Proposal = z
  .object({
    id: Id,
    says: Sentence,
    changes: z.array(Change).min(1, "a proposal shows what changes"),
    causes: z.array(Consequence),
    action: Action,
    review: Review,
  })
  .superRefine((p, ctx) => {
    if (p.review.state === "approved" && p.causes.some((c) => c.level === "block")) {
      ctx.addIssue({ code: "custom", path: ["review"], message: "a block stops the verb until it is cleared" });
    }
  });
export type Proposal = z.infer<typeof Proposal>;
