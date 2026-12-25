// A plug for the dock's agent port, step 1.32, over the seam. Something reads an ask, and the seam acts on what it read,
// through the seam's act, as a click would, row A2. The demo engine reads with the app's own reader, with no model, row
// J10: it is the first plug and the floor. From step 1.34 an agent can read instead, like eve in the lab: it picks what
// to do, and the seam still makes the proposal, so the card is the same from any plug and nothing files by itself.
// The same shape, with no agent, stands in for the router of step 2.6: it takes only an ask that names an action.
//
// Nate's answer on eve-pick-waits, Dec 8: "Every pick from any generative model waits for my yes, for good." So every
// plug says whether its thinker is a generative model. A generated pick goes to the seam marked so, and always asks
// first. The app's own reader is not one: "My own words read with no model follow the seam's rule, as built."
//
// Nate's answer on port-while-working, Dec 7: "It waits until the last one ends, and there is a Stop". Row A1. So asks
// go one at a time, in the order they were sent, and cancel is the Stop.
import { type AgentPort, type Asking, type Caller, type OpenAsk, type Pointer, PortAsk, type PortAnswer, type PortDraft, type PortReply, type PortStatus, type PortTurn, type RunStage } from "@wxbase/contracts";
import type { DemoEngine } from "./demo";
import { byAsk, type Reader, request, type Seam } from "./seam";

const ENDS = new Set<RunStage>(["done", "failed", "stuck", "cancelled"]);

/**
 * What a plug made of an ask. An act names what to do and to what, in the app's own action ids, for the seam to act on.
 * Words are the agent's answer when it does nothing. A draft, step 1.47, is fields for the app's surface for one shape:
 * it changes nothing until a person accepts it, row J10. Null means it could not tell what the ask asks for.
 */
export type Thought = { act: { action: string; targets: Pointer[] } } | { says: string } | { draft: PortDraft } | null;

/** Reads one ask. The signal ends when the person presses Stop: a thinker stops what it started. */
export type Think = (ask: PortAsk, signal: AbortSignal) => Promise<Thought>;

/** Who is asking, out of a caller. */
const askingOf = ({ who, project }: Caller): Asking => (project === undefined ? { who } : { who, project });
/** The project a thing was asked in, for the dock to show it there. */
const inOf = ({ project }: { project?: string | undefined }) => (project === undefined ? {} : { project });

/** The port's own words for a turn the person stopped. */
export const STOPPED = "Stopped. Nothing was done.";

/**
 * A port answered by the seam and a thinker. `plug` names it. `generated` says whether the thinker is a generative
 * model: if so, every pick it makes waits for a yes. `unread` is what it says when the thinker cannot tell what an ask
 * asks for. `failed` is what it says when the thinker could not be reached or broke.
 */
export function thinkingPort(seam: Seam, think: Think, how: { plug: string; generated: boolean; unread: string; failed?: string }): AgentPort {
  let asks: readonly OpenAsk[] = [];
  let status: PortStatus = null;
  let turns = 0;
  // The queue: each turn starts when the one before it ends. Row A1.
  let line: Promise<unknown> = Promise.resolve();
  const thinking = new Map<string, AbortController>();
  const stopped = new Set<string>();
  const waiting = new Set<string>();
  const heard = new Set<() => void>();
  const tell = () => {
    for (const f of heard) f();
  };
  const setStatus = (next: PortStatus) => {
    status = next;
    tell();
  };
  const endTurn = (turn: string) => {
    if (status?.turn === turn) setStatus(null);
  };
  // Follows a run through the seam's numbered events until it ends. The seam replays from the start, so a stage that
  // came before the listener is not missed.
  const follow = (asking: Asking, turn: string, run: string) => {
    setStatus({ turn, stage: "working", ...inOf(asking) });
    let ended = false;
    let stop: (() => void) | null = null;
    stop = seam.events(asking, run, (e) => {
      if (ended) return;
      if (ENDS.has(e.stage)) ended = true;
      if (status?.turn === turn) setStatus(ended ? null : { turn, stage: e.stage, ...inOf(asking) });
      if (ended) stop?.();
    });
    if (ended) stop();
  };
  const without = (id: string) => {
    asks = asks.filter((a) => a.id !== id);
  };

  const run = async (turn: string, a: PortAsk): Promise<PortTurn> => {
    waiting.delete(turn);
    if (stopped.has(turn)) return { turn, says: STOPPED };
    const stop = new AbortController();
    thinking.set(turn, stop);
    setStatus({ turn, stage: "working", ...inOf(a.caller) });
    let thought: Thought;
    try {
      thought = await think(a, stop.signal);
    } catch (e) {
      thinking.delete(turn);
      endTurn(turn);
      if (stop.signal.aborted) return { turn, says: STOPPED };
      return { turn, outcome: { outcome: "refused", why: how.failed ?? (e instanceof Error && e.message.trim() ? e.message : how.unread) } };
    }
    thinking.delete(turn);
    if (stop.signal.aborted) {
      endTurn(turn);
      return { turn, says: STOPPED };
    }
    if (!thought) {
      endTurn(turn);
      return { turn, outcome: { outcome: "refused", why: how.unread } };
    }
    if ("says" in thought) {
      endTurn(turn);
      return { turn, says: thought.says };
    }
    // Step 1.47: a draft goes back as it is. The mount parses it with the app's parser, and nothing acts on it here.
    if ("draft" in thought) {
      endTurn(turn);
      return { turn, draft: thought.draft };
    }
    // An agent's act is checked like any request. One that names nothing, or is not a request, is refused.
    let made: ReturnType<typeof request>;
    try {
      made = request(thought.act.action, thought.act.targets, {});
    } catch {
      endTurn(turn);
      return { turn, outcome: { outcome: "refused", why: how.unread } };
    }
    const outcome = await seam.act({ request: made, caller: a.caller, ...(how.generated ? { generated: true as const } : {}) });
    if (outcome.outcome === "asks") {
      asks = [...asks, { kind: "yes-no", id: `ask-${turn}`, turn, ...inOf(a.caller), proposal: outcome.proposal }];
      setStatus({ turn, stage: "needs-you", ...inOf(a.caller) });
    } else if (outcome.outcome === "done") follow(askingOf(a.caller), turn, outcome.run);
    else endTurn(turn);
    return { turn, outcome };
  };

  return {
    plug: how.plug,
    generated: how.generated,
    send(ask): Promise<PortTurn> {
      const a = PortAsk.parse(ask);
      turns += 1;
      const turn = `turn-${turns}`;
      waiting.add(turn);
      const t = line.then(() => run(turn, a));
      line = t.catch(() => undefined);
      return t;
    },
    status: () => status,
    open: () => asks,
    async respond(asking: Asking, id: string, answer: PortAnswer): Promise<PortReply> {
      const open = asks.find((a) => a.id === id);
      if (!open) throw new Error(`Nothing waits on ${id}.`);
      // The seam asks only yes or no, on a proposal. A plug that asks a question answers its own kind.
      if (open.kind !== "yes-no" || answer.kind !== "yes-no") throw new Error(`${id} waits for a yes or a no.`);
      const r = await seam.decide(asking, open.proposal.id, answer.yes);
      without(id);
      if (r.outcome?.outcome === "done") follow(asking, open.turn, r.outcome.run);
      else if (status?.turn === open.turn) setStatus(null);
      else tell();
      return { asked: { ...open, proposal: r.proposal }, outcome: r.outcome };
    },
    // The Stop. A turn that is working stops, and one that still waits its turn never starts. What waits for a yes is
    // declined, and nothing happens, row A4. A run that already acts goes on: the seam has no way to stop one.
    async cancel(asking: Asking, turn: string): Promise<boolean> {
      const working = thinking.get(turn);
      if (working) {
        working.abort();
        return true;
      }
      if (waiting.has(turn)) {
        stopped.add(turn);
        return true;
      }
      const open = asks.find((a) => a.turn === turn && a.kind === "yes-no");
      if (!open || open.kind !== "yes-no") return false;
      await seam.decide(asking, open.proposal.id, false);
      without(open.id);
      if (status?.turn === turn) setStatus(null);
      else tell();
      return true;
    },
    // What still waits, as the plug holds it. Row S8: what a reload brings back is step 2.3's, so after a reload a new
    // page's plug holds nothing.
    resume: async () => asks,
    watch(f: () => void) {
      heard.add(f);
      return () => heard.delete(f);
    },
  };
}

/** A port whose thinker is the app's own reader, with no model, row J10. */
export function seamPort(seam: Seam, read: Reader, how: { plug: string; unread: string }): AgentPort {
  return thinkingPort(
    seam,
    async (a) => {
      const act = byAsk(askingOf(a.caller), read, a.words, a.caller.where, a.context);
      return act ? { act: { action: act.request.action, targets: [...act.request.targets] } } : null;
    },
    { ...how, generated: false },
  );
}

/** The demo engine's own words when it cannot tell what an ask asks for. */
export const DEMO_UNREAD = "I could not tell what that asks for. Try close, archive, or send a reminder about, then an item, or these for what is in the tray.";

/** The demo engine as the port's plug. */
export const demoPort = (engine: DemoEngine): AgentPort => seamPort(engine, engine.read, { plug: "demo", unread: DEMO_UNREAD });
