// The seam: the one way the shell talks to an app's engine. Every caller goes through act. Row A2.
import { type Act, type Action, type Actor, type Channel, type Context, type EntityView, type Found, type Heard, type Output, type Post, type Posted, type Proposal, type Feed, type Glance, type HistoryEntry, type Landed, type Outcome, type Pointer, type ProgressEvent, Request, type Run, type Search, type Surface } from "@wxbase/contracts";

export interface Seam {
  /** What a pointer points at, as a view a float or the Record layout can show. */
  resolve(ref: Pointer): Promise<EntityView>;
  /** What can be done to these things. */
  actions(targets: readonly Pointer[]): Promise<Action[]>;
  /** Do it. The caller rides beside the request and is never optional, row A2. The act reads it for row J4. */
  act(act: Act): Promise<Outcome>;
  /** A run's events, numbered from 0, in the one list of stages, row A14. From the start, so a late listener misses nothing. */
  events(run: string, listen: (e: ProgressEvent) => void): () => void;
  /** Where a run is, and what went wrong with it. Rows A14 and A6. */
  run(id: string): Promise<Run>;
  /** The Brief's feed, in the app's order. */
  feed(): Promise<Feed>;
  /** The glance strip's figures. Each one opens what it counts. Row S5. */
  glance(): Promise<Glance[]>;
  /** The trail, newest last. Row S7b. Given a pointer, only the lines about that one thing: a Record's own history. */
  history(about?: Pointer): Promise<HistoryEntry[]>;
  /** Every run, oldest first. The Run layout lists them over time. Row W2. */
  runs(): Promise<Run[]>;
  /** What a run made, each with a start and a finish. Row W1. */
  outputs(run: string): Promise<Output[]>;
  /** A person says yes or no to a proposal. Yes acts as that person's own click. Row A3. */
  decide(proposal: string, yes: boolean, who: Actor): Promise<{ proposal: Proposal; outcome: Outcome | null }>;
  /** Picks an interrupted run up where it stopped. Row A6. */
  resume(run: string, who: Actor): Promise<Outcome>;
  /** Takes back an act by its trail line, when it has Undo. Row S7b. */
  undo(line: string, who: Actor): Promise<Outcome>;
  /**
   * Find anything's half from the app, row S27. Required: an app with nothing to search answers an empty list. Nate's pick,
   * Dec 5. The answer is checked by its contract. A newer ask aborts the older one, so a late answer never lands last.
   */
  search(ask: Search, signal?: AbortSignal): Promise<Found>;
  /**
   * Row S7e: say a line, change one, or remove one. Nate's answer, Dec 5: "A new seam call, post", and "post takes the
   * same caller as act". The caller rides beside the line, row A2. A line answers over MCP, CLI, and API the same way, row A7.
   */
  post(post: Post): Promise<Posted>;
  /** Row S7e: a record's channel, as this person sees it. Whoever can open its record sees it. */
  talk(on: Pointer, who: Actor): Promise<Channel>;
  /** Row S7e: this person has read a channel up to this moment. The app keeps it, so unread is the app's to say. */
  seen(on: Pointer, who: Actor, at: string): Promise<void>;
  /** Row S7e: talk this person has not read, for the speech mark, and the lines that name them, for Needs you. */
  heard(who: Actor): Promise<Heard>;
  /**
   * Row S7e: tells the shell when a line lands where this person may see it, from anyone, in any tab or on any device.
   * Only talk this person may see: a thread's lines reach only its people. Required: an app whose talk never changes
   * on its own answers by never calling. It returns the way to stop listening.
   */
  landed(who: Actor, tell: (l: Landed) => void): () => void;
}

const key = (p: Pointer) => `${p.app}/${p.type}/${p.id}`;

/**
 * The one request for an intent. Its targets are bare pointers in one order, so the same intent is the same
 * request from any caller. Row A2. It is checked against the contract before it leaves.
 */
export function request(action: string, targets: readonly Pointer[], inputs: Record<string, unknown>): Request {
  const bare = targets.map((t) => ({ app: t.app, type: t.type, id: t.id }));
  return Request.parse({ action, targets: bare.sort((a, b) => key(a).localeCompare(key(b))), inputs });
}

/** A click: a person pressing an action on one thing. Row J4: a person's click is a yes. */
export const byClick = (who: Actor, action: string, target: Pointer, where: Surface): Act => ({ request: request(action, [target], {}), caller: { who, how: "click", where } });

/** A bulk edit: a person acting on many things at once. Bulk asks first, as Nate answered caller-bulk. */
export const byBulk = (who: Actor, action: string, targets: readonly Pointer[], where: Surface): Act => ({ request: request(action, targets, {}), caller: { who, how: "bulk", where } });

/** What an app reads out of plain English: an action and its targets, or nothing when it cannot tell. No model, row J10. */
export type Reader = (text: string, context?: Context) => { action: string; targets: Pointer[] } | null;

/**
 * An ask: plain English, read into the same request a click would make. The agent makes it, for the person.
 * The context is what the agent is looking at, row A15: words like "these" mean what is in the tray.
 */
export function byAsk(agent: Actor, read: Reader, text: string, where: Surface, context?: Context): Act | null {
  const r = read(text, context);
  return r ? { request: request(r.action, r.targets, {}), caller: { who: agent, how: "ask", where } } : null;
}
