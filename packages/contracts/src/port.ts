// The dock's agent port: the one way the dock talks to whatever agent answers it. Step 1.32. Nate's pick on the dock's
// agent port, Dec 7: "A with a stretch of B", and A says to name the port in the contracts now. His answer on
// agent-port-start: "Now, the port only." Shaped by what eve's React hook offers, never tied to it: no WX package
// imports eve, row P6. The demo engine is the first plug, and the floor. With no plug, the dock still works, row J10.
//
// Six verbs, and the words that cross. An ask goes in with its caller beside it, row A2, and with what the agent is
// looking at, the tray's chips, row A15. What comes back is the seam's own outcome: done, refused, or a proposal that
// waits for a person's yes, row A3. An ask an agent answers files nothing by itself, row J4.
//
// Where the planning room's six questions are ruled by a row, the port follows the row:
// - Where the work is: the base's one list of words, row A14. An agent's "busy" and "resuming" are both working.
// - How an ask ends: accepted, declined, or cancelled, in the base's words for an effect, row A4. Accepted is the run's
//   own effect. Declined and cancelled made nothing happen: none.
// - A second person's yes: the proposal's review state, row S7c. Nobody reviews their own draft.
// - What the agent is looking at rides with one ask and is not kept in the trail. The trail keeps the act, row S7b.
// - A waiting yes after a reload: resume answers what the agent still holds, and the page shows the draft the person had. Row S8,
//   step 2.24.
// - What a person types while the agent works: Nate's answer on port-while-working, Dec 7: "It waits until the last one
//   ends, and there is a Stop". Row A1. A plug answers asks one at a time, in the order they were sent, and cancel is
//   the Stop.
import { z } from "zod";
import { Caller, Context, Proposal } from "./action";
import { type Asking, Id, Sentence, Words } from "./base";
import { Used } from "./host";
import { type EffectState, Outcome, RunStage } from "./work";

/**
 * Send: an ask goes in, in a person's words, with what the agent is looking at. Its caller rides beside it, row A2.
 * Step 2.23: `turn` is the name the page gives this turn, and no two asks share one. A plug uses it as the turn's id, so the page
 * can show its words and pick it up again after a reload. A plug that names its own turns still works, without either.
 * `talk` is the chat it belongs to. A new chat is a new talk, so an agent with a memory starts afresh there.
 */
export const PortAsk = z
  .strictObject({ words: Words, context: Context, caller: Caller, turn: Id.optional(), talk: Id.optional() })
  .superRefine((a, ctx) => {
    if (a.caller.how !== "ask") ctx.addIssue({ code: "custom", path: ["caller", "how"], message: "what crosses the port is an ask" });
    if (a.caller.who.kind !== "agent") ctx.addIssue({ code: "custom", path: ["caller", "who"], message: "an ask is made by the agent, for the person" });
  });
export type PortAsk = z.infer<typeof PortAsk>;

/**
 * Step 1.47, row J10: a draft, its own kind of turn. Nate's pick on wx-draft, Dec 8: "A draft is its own kind of turn,
 * handed to the app's surface". The shape it claims, by name, and its fields as the model wrote them. Nothing here
 * trusts the fields: the mount parses them with the app's own parser for that shape before any surface sees them.
 */
export const PortDraft = z.object({ shape: Words, fields: z.unknown() });
export type PortDraft = z.infer<typeof PortDraft>;

/**
 * A turn: one ask, and what came back from it. The seam's own outcome, so the dock reads one shape from any plug. Or, from
 * step 1.34, the agent's own words when it answers and does nothing: one line back at the dock, row A1's Fire. A turn
 * that was stopped says so in words too. Or, from step 1.47, a draft with fields, for the app's surface for its shape.
 * Step 2.23: `stopped` when the person stopped it part way. Then `says` is the words that had come by then, and the page adds that it
 * was stopped. One stopped before any words came says so in `says`, and leaves `stopped` off.
 * Step 2.32: `broke` when the agent broke part way, in the plug's words for why. Then `says` is the words that had come by then, and the
 * page adds that they were cut off. One that broke before any words came is a refusal, as before.
 * Release 0.11.0, row A10: `by` names who answered, when that is not the app's own agent, and `used` is what it read and wrote on the
 * person's own plan. The page shows both under the answer. A plug of an app's own leaves them off.
 */
export const PortTurn = z.union([z.object({ turn: Id, outcome: Outcome }), z.object({ turn: Id, says: Words, stopped: z.literal(true).optional(), broke: Words.optional(), by: Words.optional(), used: Used.optional() }), z.object({ turn: Id, draft: PortDraft })]);
export type PortTurn = z.infer<typeof PortTurn>;

/**
 * Open asks: what waits on a person. A yes or no on a proposal, row A3, or a question with its options. Step 2.11: project is
 * the one it was asked in, out of the ask's caller, when the app has more than one. The dock shows it there and nowhere else.
 */
export const OpenAsk = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("yes-no"), id: Id, turn: Id, project: Id.optional(), proposal: Proposal }),
  z.object({ kind: z.literal("choose"), id: Id, turn: Id, project: Id.optional(), question: Sentence, options: z.array(Words).min(2, "a question offers at least two answers") }),
]);
export type OpenAsk = z.infer<typeof OpenAsk>;

/** Respond: a person's answer to one open ask, of the same kind. */
export const PortAnswer = z.discriminatedUnion("kind", [z.object({ kind: z.literal("yes-no"), yes: z.boolean() }), z.object({ kind: z.literal("choose"), option: Words })]);
export type PortAnswer = z.infer<typeof PortAnswer>;

/** What an answer comes back with: the ask as it now stands, and what acting on it did, if it acted. */
export const PortReply = z.object({ asked: OpenAsk, outcome: Outcome.nullable() });
export type PortReply = z.infer<typeof PortReply>;

/**
 * Status: where the work is, in the base's one list of words, row A14, and in which project. Null while nothing is outstanding.
 *
 * Step 2.23, Nate's pick on live-words-where: `soFar` is the words of an answer that is still being written. It is ALL the words so
 * far, each time, and never the newest piece. A page draws what it holds and adds nothing up. Sending all of them each time
 * grows fast over a wire, so a plug that talks to a server gets pieces there and puts them together before it says them here.
 * How a wire carries them is not settled yet.
 *
 * Words that are still arriving are only shown, rows A3 and J10. Nothing acts on them. The turn's end replaces them, whatever it is.
 */
export const PortStatus = z.object({ turn: Id, stage: RunStage, project: Id.optional(), soFar: z.string().optional() }).nullable();
export type PortStatus = z.infer<typeof PortStatus>;

/** Row A14: an agent's own status words, in the base's list. An agent that is idle has no status. */
export const stageOfAgent = (status: "idle" | "busy" | "resuming"): RunStage | null => (status === "idle" ? null : "working");

/** Row A4: how an ask ended, in the base's words for an effect. Accepted is what its run really did. */
export const effectOfEnd = (end: "accepted" | "declined" | "cancelled", ran: EffectState = "none"): EffectState => (end === "accepted" ? ran : "none");

/**
 * The port. A plug answers it: the demo engine, or later an agent. Each verb is one of the six the planning room named,
 * corrected against the dock's code: the dock decides on a proposal, and follows a run through the seam.
 */
export interface AgentPort {
  /** Which plug answers: "demo" for the demo engine, "eve" for eve in the lab, "none" for no plug. */
  readonly plug: string;
  /** Step 1.47: whether its plug is a generative model. Until a person accepts a draft from one, it says a model drafted it. */
  readonly generated?: boolean | undefined;
  /** Send: an ask goes in. It waits until the turns sent before it end, and answers once the plug has an outcome. */
  send(ask: PortAsk): Promise<PortTurn>;
  /** Status: where the work is now, and the words of an answer that is still being written. */
  status(): PortStatus;
  /** Open asks: what waits on a person now, oldest first. The same list until something changes, for a page to watch. */
  open(): readonly OpenAsk[];
  /** Respond: a person answers one open ask. A yes on a proposal acts as that person's own click, row A3. Who is asking goes first, as on the seam. */
  respond(asking: Asking, ask: string, answer: PortAnswer): Promise<PortReply>;
  /**
   * Cancel: the Stop. It stops a turn that is working or still waits its turn, or declines what it left waiting for a yes.
   * It answers whether anything stopped. A run that already acts goes on where the plug cannot stop it.
   */
  cancel(asking: Asking, turn: string): Promise<boolean>;
  /**
   * Resume: pick up what still waits on this person, after the page comes back. Step 2.24: the page asks it once, when the pane stood on
   * a draft that waited for a yes, and shows that draft again if it is still here. An agent that holds nothing answers an empty list.
   */
  resume(asking: Asking): Promise<readonly OpenAsk[]>;
  /**
   * Step 2.23: how a turn ends that was asked before the page was loaded again. It answers when the turn does, as send would have.
   * Null when the plug does not hold that turn, or it was another person's: the page then says that the answer was cut off, and
   * keeps the words that had come. Left out by a plug that goes with the page.
   */
  pickUp?(asking: Asking, turn: string): Promise<PortTurn | null>;
  /** Tells the page when the status or the open asks change. It returns the way to stop listening. */
  watch(tell: () => void): () => void;
}
