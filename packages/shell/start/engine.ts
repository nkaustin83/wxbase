// The smallest engine behind the seam: three made-up jobs, one list, one card, one figure, and one action with Undo.
// Copy this file into your app, then swap each answer for your own. It keeps nothing, so a reload starts it again.
//
// In your app each call asks your server. The server decides who is asking by its own session, and what they may see and
// do. `asking`, the first thing in every call, is what the page says. It is never proof.
import { type Action, type Card, type EntityView, type Evidence, findIn, Gone, type HistoryEntry, type Pointer, prepare, type ProgressEvent, type Ref, type Result, type Run, said, type Sentence } from "@wxbase/contracts";
import type { MountSeam } from "@wxbase/shell";

const APP = "start";

type Job = { id: string; name: string; due: string; who: string; done: boolean };

const now = () => new Date().toISOString();
/** A pointer with its words. Everything the page can open is one of these. */
const jobRef = (j: Job): Ref => ({ app: APP, type: "job", id: j.id, label: j.name });
/** The two lists. A list is a record like any other: `resolve` answers it, and its first section's rows are the Collection. */
export const EVERY: Ref = { app: APP, type: "list", id: "every", label: "Every job" };
const OPEN: Ref = { app: APP, type: "list", id: "open", label: "Open jobs" };

/**
 * Row J4: what an action reaches, and how it is taken back. With no Undo, or outside the app, the page asks first. Its verb is
 * the button, so name what it does in your app. Each card has a Done button of the page's own too, only the person's own mark.
 */
const FINISH: Action = { id: "finish-job", verb: "Finish it", effect: { reach: "inside" }, takeBack: { way: "undo", how: "It is an open job again." } };

/** A new engine for one page, so two people's demos never share a list. */
export function startSeam(): MountSeam {
  const jobs: Job[] = [
    { id: "gate", name: "Mend the gate", due: "Friday", who: "Sam", done: false },
    { id: "gutters", name: "Clear the gutters", due: "Monday", who: "Ana", done: false },
    { id: "shed", name: "Paint the shed", due: "Tuesday", who: "Sam", done: false },
  ];
  const trail: (HistoryEntry & { job: string })[] = [];
  const runs: { run: Run; events: ProgressEvent[] }[] = [];

  const evidence = (): Evidence[] => [{ source: "The job list", asOf: now(), by: "system", stale: false }];
  const open = () => jobs.filter((j) => !j.done);
  const runOf = (id: string) => {
    const r = runs.find((x) => x.run.id === id);
    if (!r) throw new Gone();
    return r;
  };

  /** What came of an act, in a whole sentence with its full stop. Every act is a run, and its line in the history names it. */
  const came = (says: Sentence, effect: Result["effect"]): Result => ({ says, evidence: evidence(), assumptions: [], changes: [], effect });

  const listView = (ref: Ref, shown: readonly Job[]): EntityView => ({
    ref,
    title: ref.label,
    crumb: [],
    badges: [],
    sections: shown.length ? [{ label: "Jobs", rows: shown.map((j) => ({ label: j.name, value: j.done ? "Finished" : `Due ${j.due}`, opens: jobRef(j) })) }] : [],
    actions: [],
    evidence: evidence(),
  });

  return {
    // What a pointer points at. Everything a row, a card or a figure names has to answer here. `Gone` is for what is not there.
    async resolve(_asking, p: Pointer) {
      if (p.type === "list" && p.id === EVERY.id) return listView(EVERY, jobs);
      if (p.type === "list" && p.id === OPEN.id) return listView(OPEN, open());
      const j = jobs.find((x) => p.type === "job" && x.id === p.id);
      if (!j) throw new Gone();
      return {
        ref: jobRef(j),
        title: j.name,
        // A plain fact with nothing behind it goes here, in words. A row is only for what opens something.
        says: `Due ${j.due}. ${j.who} has it.`,
        crumb: [EVERY],
        work: j.done ? "finished" : "ready",
        badges: j.done ? [{ label: "Finished", tone: "good" }] : [],
        sections: [{ label: "About", rows: [{ label: "Still open", value: open().length === 1 ? "1 job" : `${open().length} jobs`, opens: OPEN }] }],
        actions: j.done ? [] : [FINISH.id],
        evidence: evidence(),
      };
    },
    async actions() {
      return [FINISH];
    },

    // The feed is what needs a person. Leave the last full stop off a card's title: the page adds it.
    async feed() {
      const cards: Card[] = open().map((j, rank) => ({
        id: `due-${j.id}`,
        kind: "job",
        rank,
        section: "decide",
        band: "likely",
        title: said(`${j.name} is still open`, jobRef(j)),
        about: [jobRef(j)],
        call: { says: `Finish it by ${j.due}.`, action: FINISH },
        alternates: [],
        rows: [],
        evidence: evidence(),
      }));
      return { app: APP, asOf: now(), cards };
    },
    // A figure is read as its number and then its label, like "3 open jobs". It opens what it counts.
    async glance() {
      return [{ label: open().length === 1 ? "Open job" : "Open jobs", value: open().length, reading: open().length ? `the next is due ${open()[0]?.due}` : "all done", opens: OPEN }];
    },

    // Do it, and say what came of it: done, asked first, or refused with the reason in plain words.
    async act({ request, caller }) {
      const j = jobs.find((x) => x.id === request.targets[0]?.id);
      if (request.action !== FINISH.id || !j) return { outcome: "refused", why: "This app can't do that." };
      if (j.done) return { outcome: "refused", why: "It is finished already." };
      j.done = true;
      const says = said(`${j.name} is finished.`, jobRef(j));
      const run = `run-${runs.length + 1}`;
      runs.push({
        run: { id: run, title: says, stage: "done", trouble: { trouble: "none" }, effect: "happened" },
        // A long run sends an event for each step, numbered from 0. This one has one.
        events: [{ run, seq: 0, at: now(), stage: "done", says }],
      });
      // `act` and `takeBack` on the line are what put Undo beside it in the Work pane.
      trail.push({ id: `line-${trail.length + 1}`, at: now(), who: caller.who, did: says, run, act: { request, caller }, takeBack: FINISH.takeBack, job: j.id });
      return { outcome: "done", run, result: came(says, "happened") };
    },
    async undo({ who }, line) {
      const h = trail.find((x) => x.id === line);
      const j = jobs.find((x) => x.id === h?.job);
      if (!j?.done || !h?.run) return { outcome: "refused", why: "There is nothing to take back." };
      j.done = false;
      // Undone once, a line has no Undo. The new line is part of the same run.
      h.takeBack = { way: "none" };
      const says = said(`${j.name} is open again.`, jobRef(j));
      trail.push({ id: `line-${trail.length + 1}`, at: now(), who, did: says, run: h.run, takeBack: { way: "none" }, job: j.id });
      runOf(h.run).run.effect = "undone";
      return { outcome: "done", run: h.run, result: came(says, "undone") };
    },

    // What happened. Given a pointer, only what happened to that one thing.
    async history(_asking, about) {
      return trail.filter((h) => !about || h.job === about.id).map((h) => {
        // The job is this file's own word. A line on the page has none.
        const line: HistoryEntry & { job?: string } = { ...h };
        delete line.job;
        return line;
      });
    },
    async runs() {
      return runs.map((r) => r.run);
    },
    async run(_asking, id) {
      return runOf(id).run;
    },
    events(_asking, id, listen) {
      let listening = true;
      queueMicrotask(() => runOf(id).events.forEach((e) => listening && listen(e)));
      return () => {
        listening = false;
      };
    },
    async outputs() {
      return [];
    },

    // Find anything's half from the app. An app with nothing to search answers { kinds: [], hits: [] }.
    async search(_asking, ask) {
      const found = findIn(prepare(jobs.map((j) => ({ label: j.name, ref: jobRef(j) }))), ask.words).slice(0, ask.per);
      if (!found.length) return { kinds: [], hits: [] };
      return { kinds: [{ kind: "job", words: "Jobs", count: found.length }], hits: found.map((f) => ({ ref: f.thing.ref, kind: "job", matched: f.match.matched })) };
    },

    // The rest an app this small has no use for. Each still answers. `decide` and `resume` say no by throwing or refusing.
    async decide() {
      throw new Error("Nothing waits for a yes in this app.");
    },
    async resume() {
      return { outcome: "refused", why: "Nothing here stops halfway." };
    },
    async post() {
      return { posted: false, why: "This app has no channels." };
    },
    async talk(_asking, on) {
      return { on: { ...on, label: "Talk" }, gone: false, lines: [], seen: null };
    },
    async seen() {},
    async heard() {
      return { talk: [], named: [], threads: [] };
    },
    // Three ways for your app to tell the page that something is new. Each gives back a way to stop listening.
    landed: () => () => {},
    changed: () => () => {},
  };
}
