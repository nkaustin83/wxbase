// The work pane's state: the proposal waiting for a yes, the run being followed, and what it made. Everything comes from
// the seam. Step 1.9. Step 1.45 moved it from the lab into the base, since it is the mount's: every app's pane follows a
// run the same way, row W2.
import { type AgentPort, type Asking, type EffectState, type HistoryEntry, type Outcome, type Output, type ProgressEvent, type Proposal, type Result, type Run, textOf } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";
import { useCallback, useEffect, useState } from "react";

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

export function useWork(engine: Seam, asking: Asking, port: AgentPort) {
  const [proposal, setProposal] = useState<Proposal | null>(null);
  // Step 1.88: the run a yes on this proposal led to, so an answered one is never shown over some other work.
  const [ledTo, setLedTo] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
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

  // Follow one run: its numbered events as they come, then where it ended, what it made, and the trail.
  useEffect(() => {
    if (!runId) return undefined;
    // Step 1.88: a person clicks faster than they ask. An answer about the last run, come late, never lands over this one.
    let followed = true;
    const settle = async () => {
      const now = await engine.run(asking, runId);
      if (!followed) return;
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
    const read = () => void settle().catch(() => undefined);
    read();
    const stop = engine.events(asking, runId, (e) => {
      setEvents((prev) => (prev.some((p) => p.seq === e.seq) ? prev : [...prev, e]));
      if (ENDS.has(e.stage)) read();
    });
    return () => {
      followed = false;
      stop();
    };
  }, [engine, asking, runId]);

  /** Keeps what an act on this run came back with. */
  const keepResult = (id: string, result: Result) => {
    setResults((r) => ({ ...r, [id]: result }));
    setEffects((e) => ({ ...e, [id]: { is: result.effect, by: "result" } }));
  };

  const follow = (id: string, result?: Result) => {
    if (result) keepResult(id, result);
    if (id !== runId) {
      setEvents([]);
      setRun(null);
      setOutputs([]);
      // Step 1.88: the trail too. Until this run's own came, the last one's stood under it.
      setTrail([]);
      setRunId(id);
    }
  };

  const refreshRuns = useCallback(async () => {
    setRunsKnown((k) => (k === "failed" ? null : k));
    await engine.runs(asking).then(
      (all) => {
        setRuns(all);
        setRunsKnown("read");
      },
      () => setRunsKnown("failed"),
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
    open: setOpened,
    refreshRuns,
    follow,
    /** An ask that asked first: hold its proposal until a person decides. */
    ask(p: Proposal) {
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
    async decide(yes: boolean) {
      if (!proposal) return;
      setBusy(true);
      const r = await answerProposal(port, engine, asking, proposal.id, yes).finally(() => setBusy(false));
      if (r.proposal) setProposal(r.proposal);
      if (r.outcome?.outcome === "done") {
        setLedTo(r.outcome.run);
        follow(r.outcome.run, r.outcome.result);
      }
    },
    async resume() {
      if (!runId) return;
      setBusy(true);
      const o = await engine.resume(asking, runId);
      if (o.outcome === "done") keepResult(runId, o.result);
      setTrail((await engine.history(asking)).filter((h) => h.run === runId));
      setBusy(false);
    },
    async undo(line: HistoryEntry) {
      if (!line.run) return;
      const id = line.run;
      setBusy(true);
      const o = await engine.undo(asking, line.id);
      if (o.outcome === "done") keepResult(id, o.result);
      setTrail((await engine.history(asking)).filter((h) => h.run === id));
      setBusy(false);
    },
    /** A line can be taken back when it was an act with Undo, and nothing since has undone it. */
    canUndo(line: HistoryEntry) {
      return Boolean(line.act && line.takeBack.way === "undo" && !trail.some((t) => textOf(t.did) === `Undid: ${textOf(line.did)}`));
    },
  };
}
