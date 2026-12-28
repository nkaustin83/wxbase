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
import { type AgentPort, type Asking, type Caller, type OpenAsk, type Outcome, type Pointer, PortAsk, type PortAnswer, type PortDraft, type PortReply, type PortStatus, type PortTurn, type RunStage } from "@wxbase/contracts";
import type { DemoEngine } from "./demo";
import { byAsk, type Reader, request, type Seam } from "./seam";

const ENDS = new Set<RunStage>(["done", "failed", "stuck", "cancelled"]);

/**
 * What a plug made of an ask. An act names what to do and to what, in the app's own action ids, for the seam to act on.
 * Words are the agent's answer when it does nothing. A draft, step 1.47, is fields for the app's surface for one shape:
 * it changes nothing until a person accepts it, row J10. Null means it could not tell what the ask asks for.
 */
export type Thought = { act: { action: string; targets: Pointer[] } } | { says: string } | { draft: PortDraft } | null;

/**
 * Step 2.23: the turn being answered, and how its thinker shows words before the end. `say` takes ALL the words so far, never the
 * newest piece. They are shown and nothing more: what the thinker returns replaces them.
 */
export type Live = { turn: string; say(soFar: string): void };

/**
 * Reads one ask. The signal ends when the person presses Stop: a thinker stops what it started. `live` is there for one that can
 * show its words as they come. A thinker that cannot leaves it alone.
 */
export type Think = (ask: PortAsk, signal: AbortSignal, live: Live) => Promise<Thought>;

/**
 * Step 2.23: how a plug whose agent outlives the page goes on with a turn asked before a reload. The ask as it was sent, and how to
 * hear the rest of it. Null when the agent does not hold that turn.
 */
export type PickUp = (asking: Asking, turn: string) => Promise<{ ask: PortAsk; think: Think } | null>;

/** Who is asking, out of a caller. */
const askingOf = ({ who, project }: Caller): Asking => (project === undefined ? { who } : { who, project });
/** The project a thing was asked in, for the dock to show it there. */
const inOf = ({ project }: { project?: string | undefined }) => (project === undefined ? {} : { project });

/**
 * Whether an ask was made for this person, in this project. A turn is picked up by the one who asked, and by nobody else. Step 2.32: by
 * their id alone. Two people can share a name, so a turn whose caller carried no id is picked up by nobody.
 */
const askedBy = ({ who, project }: Caller, asking: Asking): boolean =>
  project === asking.project && who.kind === "agent" && asking.who.kind === "person" && who.actingForId === asking.who.id;
/** A turn's own name, when the page gave it none. */
export const newTurn = () => `turn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
/** How many ended turns a port still holds, for a page that comes back to one. */
const HOLDS = 20;

/** Said when the app did not answer an act the agent asked for. */
const ACT_LOST = "No answer came back, so it may not be done. Look before you ask again.";

/** The port's own words for a turn the person stopped before any words came. */
export const STOPPED = "Stopped. Nothing was done.";

/**
 * A port answered by the seam and a thinker. `plug` names it. `generated` says whether the thinker is a generative
 * model: if so, every pick it makes waits for a yes. `unread` is what it says when the thinker cannot tell what an ask
 * asks for. `failed` is what it says when the thinker could not be reached or broke: under the words that came, when any did. `pickUp`, step 2.23, is for an agent that
 * goes on while the page is loaded again.
 */
export function thinkingPort(seam: Seam, think: Think, how: { plug: string; generated: boolean; unread: string; failed?: string; pickUp?: PickUp }): AgentPort {
  let asks: readonly OpenAsk[] = [];
  let status: PortStatus = null;
  // Step 2.23: each turn's ask and its end, so a page that comes back finds how it ended. The oldest ended ones go first.
  const turns = new Map<string, { ask: PortAsk; end: Promise<PortTurn>; over: boolean }>();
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

  const run = async (turn: string, a: PortAsk, by: Think): Promise<PortTurn> => {
    waiting.delete(turn);
    if (stopped.has(turn)) return { turn, says: STOPPED };
    const stop = new AbortController();
    thinking.set(turn, stop);
    setStatus({ turn, stage: "working", ...inOf(a.caller) });
    // Step 2.23: the words so far ride on the status, and stay when the person stops it. After a Stop, none are taken.
    let came = "";
    const live: Live = {
      turn,
      say(soFar) {
        if (stop.signal.aborted || thinking.get(turn) !== stop || !soFar.trim()) return;
        came = soFar;
        setStatus({ turn, stage: "working", ...inOf(a.caller), soFar });
      },
    };
    const cut = (): PortTurn => (came ? { turn, says: came.trim(), stopped: true } : { turn, says: STOPPED });
    // The Stop ends the turn at once, though a thinker that is slow to hear it goes on for a while.
    const pressed = new Promise<null>((r) => stop.signal.addEventListener("abort", () => r(null), { once: true }));
    let thought: Thought;
    try {
      thought = await Promise.race([by(a, stop.signal, live), pressed]);
    } catch (e) {
      thinking.delete(turn);
      endTurn(turn);
      if (stop.signal.aborted) return cut();
      const why = how.failed ?? (e instanceof Error && e.message.trim() ? e.message : how.unread);
      // Step 2.32: an agent that breaks part way keeps the words that came. It had not come to an act, so nothing was done.
      return came ? { turn, says: came.trim(), broke: why } : { turn, outcome: { outcome: "refused", why } };
    }
    thinking.delete(turn);
    if (stop.signal.aborted) {
      endTurn(turn);
      return cut();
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
    let outcome: Outcome;
    try {
      outcome = await seam.act({ request: made, caller: a.caller, ...(how.generated ? { generated: true as const } : {}) });
    } catch {
      // Step 2.23: the turn stayed at work for good, and the page said nothing. What the app did, nobody knows.
      endTurn(turn);
      return { turn, outcome: { outcome: "refused", why: ACT_LOST } };
    }
    if (outcome.outcome === "asks") {
      asks = [...asks, { kind: "yes-no", id: `ask-${turn}`, turn, ...inOf(a.caller), proposal: outcome.proposal }];
      setStatus({ turn, stage: "needs-you", ...inOf(a.caller) });
    } else if (outcome.outcome === "done") follow(askingOf(a.caller), turn, outcome.run);
    else endTurn(turn);
    return { turn, outcome };
  };

  // A turn goes in the queue, and its end is held for a while.
  const start = (turn: string, ask: PortAsk, by: Think): Promise<PortTurn> => {
    waiting.add(turn);
    const end = line.then(() => run(turn, ask, by));
    line = end.catch(() => undefined);
    const held = { ask, end, over: false };
    turns.set(turn, held);
    void line.then(() => {
      held.over = true;
      for (const [t, h] of turns) {
        if (turns.size <= HOLDS) break;
        if (h.over) turns.delete(t);
      }
    });
    return end;
  };

  return {
    plug: how.plug,
    generated: how.generated,
    send(ask): Promise<PortTurn> {
      const a = PortAsk.parse(ask);
      return start(a.turn && !turns.has(a.turn) ? a.turn : newTurn(), a, think);
    },
    async pickUp(asking: Asking, turn: string): Promise<PortTurn | null> {
      const held = turns.get(turn);
      if (held) return askedBy(held.ask.caller, asking) ? held.end : null;
      const kept = await how.pickUp?.(asking, turn);
      if (!kept || !askedBy(kept.ask.caller, asking)) return null;
      // Two pages may ask for one turn at once: the first of them started it.
      return turns.get(turn)?.end ?? start(turn, kept.ask, kept.think);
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
    // The Stop. A turn that is working stops, with the words it had, and one that still waits its turn never starts. What waits for a yes is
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
    // What still waits, as this page holds it. After a reload a new page holds nothing, so an agent on a server, which does, answers
    // resume itself. Step 2.24: the page asks it once as it opens, and shows the draft that waited again.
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
