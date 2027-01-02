// The seam: the one way the shell talks to an app's engine. Every caller goes through act. Row A2.
import { type Act, type Action, type Asking, type Changed, type Channel, type Context, type EntityView, type Flow, type FlowAsk, type Found, type Heard, type Output, type Post, type Posted, type Proposal, type Feed, type Glance, type GroupAsk, type HistoryEntry, type Landed, type OpenedLayer, type Outcome, type PageAsk, type PageRead, type Pointer, type ProgressEvent, Request, type RowsAsk, type RowsPage, type Run, type Search, type Surface } from "@wxbase/contracts";

/**
 * Step 2.11, row A2, Nate's pick on reads-name-who: "Yes, reads and changes both". Every call says who is asking first, and the
 * project, when the app has more than one. act and post carry it as their caller, with how and where beside it.
 *
 * The app's server decides who the person is, by its own session, and refuses a project they may not open. What the page says
 * is never proof.
 */
export interface Seam {
  /**
   * Step 2.53, row P6: one read for all a page asks at once, as it opens and as a person goes to a record. The ask names each part that is
   * wanted, and an app brings all of them, or some. What it leaves out is asked for on its own, by the calls below, and so is all of it when
   * this fails or takes over 10 seconds. An app may begin it before the page's own code is there, in the first lines of its page, and answer
   * here with what it already has. An app may leave this out, and the page asks for each part on its own.
   */
  open?(asking: Asking, ask: PageAsk, signal: AbortSignal): Promise<PageRead>;
  /**
   * What a pointer points at, as a view a float or the Record layout can show. Throw `Gone` for what is gone. The page may hand you more than
   * a pointer's three parts, such as the words it shows. Across a wire, take the three and leave the rest: `Pointer.strip()`, since `Pointer`
   * itself refuses what it does not know. The same holds for `history` and `actions`.
   */
  resolve(asking: Asking, ref: Pointer): Promise<EntityView>;
  /**
   * Step 2.20, row S5: one page of a long list, as the person set it. The app does the filtering, the sorting and the grouping, and
   * says what it really used. The answer is checked by its contract. A newer ask aborts the older one. An app may leave this out, and
   * its lists are then read whole, through resolve. It may answer null for a list it would rather have read so.
   */
  rows?(asking: Asking, ask: RowsAsk, signal: AbortSignal): Promise<RowsPage | null>;
  /**
   * Step 2.49, row S5: what is in one layer of a record, for a layer the view says comes `later`. It is asked when a person opens it. The
   * answer is checked by its contract, and closing the record aborts it. An app whose layers all come with the view leaves this out.
   */
  layer?(asking: Asking, of: Pointer, layer: string, signal: AbortSignal): Promise<OpenedLayer>;
  /**
   * Step 2.51, row S14: a Flow, whole: its steps, and each item with every stay since a time. One read brings its past too, so playing it
   * back asks nothing more. The answer is checked by its contract. A newer ask aborts the older one. An app with no Flow place leaves it out.
   * With a `from`, each item's first stay is the one in force at that time, though it began before: `staysSince` of the contracts cuts it so.
   */
  flow?(asking: Asking, ask: FlowAsk, signal: AbortSignal): Promise<Flow>;
  /** What can be done to these things. Step 2.20: to many at once, when a person ticks rows in a list. */
  actions(asking: Asking, targets: readonly Pointer[]): Promise<Action[]>;
  /**
   * Do it. The caller rides beside the request and is never optional, row A2. The act reads it for row J4. Step 2.20: when a person's
   * own press asks first, as on many things at once, the draft is the app's own: `draftedBy` names the system or a rule, never that
   * person. Row S7c: nobody reviews their own draft, so with their name on it they could never say yes. Step 2.65: a request with a
   * `group` is for every row of that group, and its one target is the list. An app that does so many at a time answers `howMany` in its
   * result, and the page offers the rest in one more press. Only a group whose part has `acts` is ever asked for so.
   */
  act(act: Act): Promise<Outcome>;
  /** A run's events, numbered from 0, in the one list of stages, row A14. From the start, so a late listener misses nothing. */
  events(asking: Asking, run: string, listen: (e: ProgressEvent) => void): () => void;
  /** Where a run is, and what went wrong with it. Rows A14 and A6. */
  run(asking: Asking, id: string): Promise<Run>;
  /** The Brief's feed, in the app's order. */
  feed(asking: Asking): Promise<Feed>;
  /** The glance strip's figures. Each one opens what it counts. Row S5. */
  glance(asking: Asking): Promise<Glance[]>;
  /** The trail, newest last. Row S7b. Given a pointer, only the lines about that one thing: a Record's own history. */
  history(asking: Asking, about?: Pointer): Promise<HistoryEntry[]>;
  /** Every run, oldest first. The Run layout lists them over time. Row W2. */
  runs(asking: Asking): Promise<Run[]>;
  /** What a run made, each with a start and a finish. Row W1. */
  outputs(asking: Asking, run: string): Promise<Output[]>;
  /** A person says yes or no to a proposal. Yes acts as that person's own click. Row A3. */
  decide(asking: Asking, proposal: string, yes: boolean): Promise<{ proposal: Proposal; outcome: Outcome | null }>;
  /** Picks an interrupted run up where it stopped. Row A6. */
  resume(asking: Asking, run: string): Promise<Outcome>;
  /** Takes back an act by its trail line, when it has Undo. Row S7b. */
  undo(asking: Asking, line: string): Promise<Outcome>;
  /**
   * Find anything's half from the app, row S27. Required: an app with nothing to search answers an empty list. Nate's pick,
   * Dec 5. The answer is checked by its contract. A newer ask aborts the older one, so a late answer never lands last.
   */
  search(asking: Asking, ask: Search, signal?: AbortSignal): Promise<Found>;
  /**
   * Row S7e: say a line, change one, or remove one. Nate's answer, Dec 5: "A new seam call, post", and "post takes the
   * same caller as act". The caller rides beside the line, row A2. A line answers over MCP, CLI, and API the same way, row A7.
   */
  post(post: Post): Promise<Posted>;
  /** Row S7e: a record's channel, as this person sees it. Whoever can open its record sees it. */
  talk(asking: Asking, on: Pointer): Promise<Channel>;
  /** Row S7e: this person has read a channel up to this moment. The app keeps it, so unread is the app's to say. */
  seen(asking: Asking, on: Pointer, at: string): Promise<void>;
  /** Row S7e: talk this person has not read, for the speech mark, and the lines that name them, for Needs you. */
  heard(asking: Asking): Promise<Heard>;
  /**
   * Row S7e: tells the shell when a line lands where this person may see it, from anyone, in any tab or on any device.
   * Only talk this person may see: a thread's lines reach only its people. Required: an app whose talk never changes
   * on its own answers by never calling. It returns the way to stop listening.
   */
  landed(asking: Asking, tell: (l: Landed) => void): () => void;
  /**
   * Step 2.13: tells the shell that the feed or the glance is not what it was, so the page reads it again. Required: an app
   * with nothing to tell never calls. It returns the way to stop listening. Step 2.20: `{ list }` names a list that changed. The page
   * reads it again, and moves no row under the person: it says how many are new, with a press that shows them. Step 2.51: `{ flow }`
   * names a Flow that changed, and the page reads it again and shows where each item stands now.
   */
  changed(asking: Asking, tell: (what: Changed) => void): () => void;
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
export const byClick = (asking: Asking, action: string, target: Pointer, where: Surface): Act => ({ request: request(action, [target], {}), caller: { ...asking, how: "click", where } });

/** A bulk edit: a person acting on many things at once. Bulk asks first, as Nate answered caller-bulk. Step 2.20: `inputs` is what they filled in. */
export const byBulk = (asking: Asking, action: string, targets: readonly Pointer[], where: Surface, inputs: Record<string, unknown> = {}): Act => ({ request: request(action, targets, inputs), caller: { ...asking, how: "bulk", where } });

/** Step 2.65, row S5: a bulk edit on one whole group of a list, which may hold more than the page has read. So it names the list and the group, and no row. */
export const byGroup = (asking: Asking, action: string, list: Pointer, group: GroupAsk, where: Surface, inputs: Record<string, unknown> = {}): Act => ({ request: Request.parse({ ...request(action, [list], inputs), group }), caller: { ...asking, how: "bulk", where } });

/** What an app reads out of plain English: an action and its targets, or nothing when it cannot tell. No model, row J10. */
export type Reader = (text: string, context?: Context) => { action: string; targets: Pointer[] } | null;

/**
 * An ask: plain English, read into the same request a click would make. The agent makes it, for the person, so the one asking is the agent.
 * The context is what the agent is looking at, row A15: words like "these" mean what is in the tray.
 */
export function byAsk(asking: Asking, read: Reader, text: string, where: Surface, context?: Context): Act | null {
  const r = read(text, context);
  return r ? { request: request(r.action, r.targets, {}), caller: { ...asking, how: "ask", where } } : null;
}
