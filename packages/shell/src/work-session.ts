// The work pane's state: the proposal waiting for a yes, the run being followed, and what it made. Everything comes from
// the seam. Step 1.9. Step 1.45 moved it from the lab into the base, since it is the mount's: every app's pane follows a
// run the same way, row W2.
import { type Actor, type AgentPort, type HistoryEntry, type Output, type ProgressEvent, type Proposal, type Result, type Run, textOf } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";
import { useEffect, useState } from "react";

const ENDS = new Set<Run["stage"]>(["done", "failed", "stuck", "cancelled"]);

export function useWork(engine: Seam, who: Actor, port: AgentPort) {
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [events, setEvents] = useState<ProgressEvent[]>([]);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [outputs, setOutputs] = useState<Output[]>([]);
  const [trail, setTrail] = useState<HistoryEntry[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [opened, setOpened] = useState<Output | null>(null);
  const [busy, setBusy] = useState(false);

  // Follow one run: its numbered events as they come, then where it ended, what it made, and the trail.
  useEffect(() => {
    if (!runId) return undefined;
    const settle = async () => {
      setRun(await engine.run(runId));
      setOutputs(await engine.outputs(runId));
      setTrail((await engine.history()).filter((h) => h.run === runId));
      setRuns(await engine.runs());
    };
    void settle();
    return engine.events(runId, (e) => {
      setEvents((prev) => (prev.some((p) => p.seq === e.seq) ? prev : [...prev, e]));
      if (ENDS.has(e.stage)) void settle();
    });
  }, [engine, runId]);

  const follow = (id: string, result?: Result) => {
    if (result) setResults((r) => ({ ...r, [id]: result }));
    if (id !== runId) {
      setEvents([]);
      setRun(null);
      setOutputs([]);
      setRunId(id);
    }
  };

  const refreshRuns = async () => setRuns(await engine.runs());

  return {
    proposal,
    run,
    events,
    result: runId ? (results[runId] ?? null) : null,
    outputs,
    trail,
    runs,
    opened,
    busy,
    open: setOpened,
    refreshRuns,
    follow,
    /** An ask that asked first: hold its proposal until a person decides. */
    ask(p: Proposal) {
      setProposal(p);
      setRunId(null);
      setRun(null);
      setEvents([]);
      setOutputs([]);
    },
    // Step 1.32: a yes or a no answers the port's open ask for this proposal. A yes acts as this person's own click.
    async decide(yes: boolean) {
      if (!proposal) return;
      const id = proposal.id;
      const open = port.open().find((a) => a.kind === "yes-no" && a.proposal.id === id);
      if (!open) return;
      setBusy(true);
      const r = await port.respond(open.id, { kind: "yes-no", yes }, who);
      if (r.asked.kind === "yes-no") setProposal(r.asked.proposal);
      if (r.outcome?.outcome === "done") follow(r.outcome.run, r.outcome.result);
      setBusy(false);
    },
    async resume() {
      if (!runId) return;
      setBusy(true);
      const o = await engine.resume(runId, who);
      if (o.outcome === "done") setResults((r) => ({ ...r, [runId]: o.result }));
      setTrail((await engine.history()).filter((h) => h.run === runId));
      setBusy(false);
    },
    async undo(line: HistoryEntry) {
      if (!line.run) return;
      const id = line.run;
      setBusy(true);
      const o = await engine.undo(line.id, who);
      if (o.outcome === "done") setResults((r) => ({ ...r, [id]: o.result }));
      setTrail((await engine.history()).filter((h) => h.run === id));
      setBusy(false);
    },
    /** A line can be taken back when it was an act with Undo, and nothing since has undone it. */
    canUndo(line: HistoryEntry) {
      return Boolean(line.act && line.takeBack.way === "undo" && !trail.some((t) => textOf(t.did) === `Undid: ${textOf(line.did)}`));
    },
  };
}
