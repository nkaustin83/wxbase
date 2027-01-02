// The work pane's state: the proposal waiting for a yes, the run being followed, and what it made. Everything comes from
// the seam. Step 1.9. Step 1.45 moved it from the lab into the base, since it is the mount's: every app's pane follows a
// run the same way, row W2.
import { type AgentPort, type Asking, type EffectState, type HistoryEntry, isGone, type Outcome, type Output, type ProgressEvent, type Proposal, type Result, type Run, type Sentence, textOf } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";
import { useCallback, useEffect, useRef, useState } from "react";
import { answered, NO_ANSWER, STILL_OUT } from "./answer";
import { notDone as refusedWords } from "./form";
import { listens } from "./listens";

const ENDS = new Set<Run["stage"]>(["done", "failed", "stuck", "cancelled"]);

/**
 * Step 1.63, Lines' door 14: a person's yes or no on a proposal in the pane. One the port asked for goes back through the
 * port, so its turn ends there. One it never asked for, like the proposal a stage Accept's "asks" outcome holds, goes to
 * the seam's own decide. Before, that yes found no ask on the port and reached nothing.
 */
export async function answerProposal(port: AgentPort, engine: Pick<Seam, "decide">, asking: Asking, proposal: string, yes: boolean): Promise<{ proposal: Proposal | null; outcome: Outcome | null }> {
  const open = port.open().find((a) => a.kind === "yes-no" && a.proposal.id === proposal);
  if (open) {
    const r = await port.respond(asking, open.id, { kind: "yes-no", yes });
    return { proposal: r.asked.kind === "yes-no" ? r.asked.proposal : null, outcome: r.outcome };
  }
  return engine.decide(asking, proposal, yes);
}

/** What really happened because of each run, and who said so last: an act's own result, or the run itself. */
type Effects = Record<string, { is: EffectState; by: "result" | "run" } | undefined>;
/**
 * Step 1.90: what a run says of itself, read again. The newest word stands. A run that no longer says takes back only its own
 * word, since what an act's result said is still so.
 */
export const effectsAfter = (e: Effects, id: string, said: EffectState | undefined): Effects =>
  said ? { ...e, [id]: { is: said, by: "run" } } : e[id]?.by === "run" ? { ...e, [id]: undefined } : e;

/** `was`, step 2.24: what the pane was on before the page was loaded again. */
export function useWork(engine: Seam, asking: Asking, port: AgentPort, was: { run?: string | undefined; proposal?: string | undefined } = {}) {
  const [proposal, setProposal] = useState<Proposal | null>(null);
  // Step 1.88: the run a yes on this proposal led to, so an answered one is never shown over some other work.
  const [ledTo, setLedTo] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(was.run ?? null);
  const [before] = useState(was);
  // The draft that waited for a yes is there again when the agent still holds it, and the person has not started other work.
  useEffect(() => {
    if (!before.proposal) return undefined;
    let over = false;
    void port.resume(asking).then(
      (asks) => {
        const its = asks.flatMap((a) => (a.kind === "yes-no" && a.proposal.id === before.proposal ? [a.proposal] : []))[0];
        if (its && !over) setProposal((now) => now ?? its);
      },
      () => undefined,
    );
    return () => {
      over = true;
    };
  }, [port, asking, before]);
  const [run, setRun] = useState<Run | null>(null);
  const [events, setEvents] = useState<ProgressEvent[]>([]);
  const [results, setResults] = useState<Record<string, Result>>({});
  // Step 1.90, row A4: what really happened because of each run, as last told: by an act's own result, or by the run itself.
  const [effects, setEffects] = useState<Effects>({});
  const [outputs, setOutputs] = useState<Output[]>([]);
  const [trail, setTrail] = useState<HistoryEntry[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  // Step 1.93: whether the list of runs has been read, so a page never says there are none before it knows.
  const [runsKnown, setRunsKnown] = useState<"read" | "failed" | null>(null);
  const [opened, setOpened] = useState<Output | null>(null);
  const [busy, setBusy] = useState(false);
  // Step 2.22: why the last press in the pane was not done: a yes, a pick up or an Undo that the app refused, or never answered.
  // Each said nothing, and one that never answered left every button in the pane shut.
  const [notDone, setNotDone] = useState<Sentence | null>(null);
  // Step 2.29: one still out after a while says so, and the buttons open. Its answer lands whenever it comes.
  const last = useRef(0);
  const press = async (act: () => Promise<Outcome | null>) => {
    const mine = ++last.current;
    setBusy(true);
    setNotDone(null);
    const o = await answered(act(), () => {
      if (last.current !== mine) return;
      setBusy(false);
      setNotDone(STILL_OUT);
    }).catch(() => NO_ANSWER);
    if (last.current !== mine) return;
    setBusy(false);
    setNotDone(null);
    if (typeof o === "string") setNotDone(o);
    else if (o?.outcome === "refused") setNotDone(refusedWords(o.why));
  };

  // The runs an act here came back with. What such a one did is still said, though the app cannot read it back.
  const told = useRef(new Set<string>());
  // Follow one run: its numbered events as they come, then where it ended, what it made, and the trail.
  useEffect(() => {
    if (!runId) return undefined;
    // Step 1.88: a person clicks faster than they ask. An answer about the last run, come late, never lands over this one.
    let followed = true;
    let known = false;
    const settle = async () => {
      const now = await engine.run(asking, runId);
      if (!followed) return;
      known = true;
      setRun(now);
      setEffects((e) => effectsAfter(e, runId, now.effect));
      const [made, lines, all] = await Promise.all([engine.outputs(asking, runId), engine.history(asking), engine.runs(asking)]);
      if (!followed) return;
      setOutputs(made);
      setTrail(lines.filter((h) => h.run === runId));
      setRuns(all);
      setRunsKnown("read");
    };
    // An app whose seam cannot read back a run it named leaves the pane as it was. What was done is still said where it was clicked.
    // Step 2.24: one from before a reload, or from where they were last, is let go when the app says it is gone, so the pane does not
    // stand on nothing. A read that only failed lets go of nothing, and is asked once more when the person looks at the page again.
    const read = () => void settle().catch((e: unknown) => (followed && !known && isGone(e) && !told.current.has(runId) ? setRunId((now) => (now === runId ? null : now)) : undefined));
    read();
    const looked = () => (known || document.visibilityState !== "visible" ? undefined : read());
    document.addEventListener("visibilitychange", looked);
    const stop = listens("a run's steps", () =>
      engine.events(asking, runId, (e) => {
        setEvents((prev) => (prev.some((p) => p.seq === e.seq) ? prev : [...prev, e]));
        if (ENDS.has(e.stage)) read();
      }),
    );
    return () => {
      followed = false;
      document.removeEventListener("visibilitychange", looked);
      stop();
    };
  }, [engine, asking, runId]);

  /** Keeps what an act on this run came back with. */
  const keepResult = (id: string, result: Result) => {
    told.current.add(id);
    setResults((r) => ({ ...r, [id]: result }));
    setEffects((e) => ({ ...e, [id]: { is: result.effect, by: "result" } }));
  };

  /** The run's trail, read again. One that can't be read leaves the lines as they were: what was done was done. */
  const readTrail = (id: string) =>
    engine.history(asking).then(
      (all) => setTrail(all.filter((h) => h.run === id)),
      () => undefined,
    );

  const follow = (id: string, result?: Result) => {
    if (result) keepResult(id, result);
    if (id !== runId) {
      setNotDone(null);
      setEvents([]);
      setRun(null);
      setOutputs([]);
      // Step 1.88: the trail too. Until this run's own came, the last one's stood under it.
      setTrail([]);
      setRunId(id);
    }
  };

  /** `quiet`: read again under a list that is there. One that cannot be read leaves that as it was. */
  const refreshRuns = useCallback(async (quiet = false) => {
    setRunsKnown((k) => (k === "failed" ? null : k));
    await engine.runs(asking).then(
      (all) => {
        setRuns(all);
        setRunsKnown("read");
      },
      () => setRunsKnown((k) => (quiet && k === "read" ? k : "failed")),
    );
  }, [engine, asking]);

  return {
    proposal,
    /**
     * Step 1.88, row W2: the proposal as the pane shows it. One that waits always shows. One that was answered shows with the
     * work it led to, and goes when the pane follows other work, since a yes to one thing is not a yes to the next.
     */
    shown: proposal && (proposal.review.state === "waiting" || !runId || runId === ledTo) ? proposal : null,
    /** The run the pane follows, by its id, from the moment it does. */
    following: runId,
    run,
    events,
    result: runId ? (results[runId] ?? null) : null,
    /** Step 1.90: null is not known. With no run followed, nothing has happened. */
    effect: runId ? (effects[runId]?.is ?? null) : ("none" as const),
    outputs,
    trail,
    runs,
    runsKnown,
    opened,
    busy,
    notDone,
    open: setOpened,
    refreshRuns,
    follow,
    /** An ask that asked first: hold its proposal until a person decides. */
    ask(p: Proposal) {
      setNotDone(null);
      setProposal(p);
      setLedTo(null);
      setRunId(null);
      setRun(null);
      setEvents([]);
      setOutputs([]);
      setTrail([]);
    },
    // Step 1.32: a yes or a no answers the port's open ask for this proposal. A yes acts as this person's own click.
    // Step 1.63, door 14: one the port never asked for, as a stage Accept's, goes to the seam. See answerProposal.
    // Step 2.22: `then` hears what came of it in the same breath, so what waited on it elsewhere never shows a moment that is not so.
    async decide(yes: boolean, then?: (proposal: string, o: Outcome | null) => void) {
      if (!proposal) return;
      await press(async () => {
        const r = await answerProposal(port, engine, asking, proposal.id, yes);
        if (r.proposal) setProposal(r.proposal);
        if (r.outcome?.outcome === "done") {
          setLedTo(r.outcome.run);
          follow(r.outcome.run, r.outcome.result);
        }
        then?.(proposal.id, r.outcome);
        // A person's own no comes back as not done, which is what they asked for.
        return yes ? r.outcome : null;
      });
    },
    async resume() {
      if (!runId) return;
      await press(async () => {
        const o = await engine.resume(asking, runId);
        if (o.outcome === "done") keepResult(runId, o.result);
        await readTrail(runId);
        return o;
      });
    },
    /** Step 2.26: `then` hears that it was taken back, so a card that said it was done is asked again. */
    async undo(line: HistoryEntry, then?: () => void) {
      if (!line.run) return;
      const id = line.run;
      await press(async () => {
        const o = await engine.undo(asking, line.id);
        if (o.outcome === "done") keepResult(id, o.result);
        await readTrail(id);
        if (o.outcome === "done") then?.();
        return o;
      });
    },
    /** Step 2.65: a run was taken back where it was pressed, and not here. The pane says so too, when it shows that run. */
    async heardUndone(id: string, result: Result) {
      keepResult(id, result);
      if (id === runId) await readTrail(id);
    },
    /** A line can be taken back when it was an act with Undo, and nothing since has undone it. */
    canUndo(line: HistoryEntry) {
      return Boolean(line.act && line.takeBack.way === "undo" && !trail.some((t) => textOf(t.did) === `Undid: ${textOf(line.did)}`));
    },
  };
}

/**
 * Step 2.24, row A14: a page that shows the runs reads them again when the app has said that something changed, and when the person looks
 * at it again. When each was last heard from stands in its line, and an old one would say so of a run that is well.
 */
export function useRunsCurrent(shown: boolean, again: (quiet: boolean) => Promise<void>, said: readonly [unknown, unknown]) {
  const [feed, figures] = said;
  const was = useRef(said);
  useEffect(() => {
    const [f, g] = was.current;
    was.current = [feed, figures];
    // The first time each comes, the runs were asked for just now.
    if (shown && ((f && f !== feed) || (g && g !== figures))) void again(true);
  }, [shown, again, feed, figures]);
  useEffect(() => {
    if (!shown) return undefined;
    const looked = () => (document.visibilityState === "visible" ? void again(true) : undefined);
    document.addEventListener("visibilitychange", looked);
    return () => document.removeEventListener("visibilitychange", looked);
  }, [shown, again]);
}
