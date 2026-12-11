// The lane. One app's jobs, its lines, its model, its call log, and what it learns from Undo.
// The order of work for any decision: a rule first, then this lane for a fixed choice, then a person. Row J10: every job
// has a floor, and the app works with every model off. A model only scores here. It never acts: the contracts refuse a
// model as a caller.
import type { Action, Actor, Band, Call, Card, Pointer } from "@wxbase/contracts";
import { band, type OpenLines } from "./band";
import { answersOf, failures, type FloorReason, type JobLines, type Line, type LinesFile, type QuestionsFile } from "./formats";
import { callLog } from "./log";
import { type Answer, type Model, off, readAnswer } from "./model";
import { GATEWAY, MODELS } from "./models";
import { buildQuestions, fingerprint, listProblems } from "./questions";

export type LaneOptions = {
  /** The app's id, for the owner's cards. */
  app: string;
  model: Model;
  questions: QuestionsFile;
  lines: LinesFile;
  /** What the app can do. Each answer's call names one. */
  actions: readonly Action[];
  /** The app's fixed lists a pick must match, by job. */
  lists?: Record<string, readonly string[]>;
  /** The clock, as an ISO time with its offset. */
  now: () => string;
  /** How long a call may take before the job returns its floor. */
  timeoutMs?: number;
  /**
   * What the app calls a job, in everything a person or a tool reads from the lane: its cards, its errors, and what
   * its cards are about. "job" when not given. Lines' door missing list, item 4, Dec 8: Lines says rule.
   */
  noun?: string;
};

/** What a job gives the screen. A floor carries its reason. A model's answer carries its numbers. */
export type Decision = { job: string; band: Band; call: Call; alternates: Call[] } & ({ floor: true; reason: FloorReason } | { floor: false; answer: Answer });

/** Whether each line is open now, and if not, why, in plain words. */
export type LineState = { call: { open: boolean; why: string[] }; file: { open: boolean; why: string[] } };

/** Improvement 8: a person's Undo, Not this?, or pick from the short list, and a pick the app filed. */
export type Learned =
  | { kind: "filed"; job: string; about: readonly Pointer[]; answer: string }
  | { kind: "undo"; job: string; about: readonly Pointer[]; answer: string }
  | { kind: "not-this"; job: string; about: readonly Pointer[]; answer: string }
  | { kind: "short-list"; job: string; about: readonly Pointer[]; answer: string; chosen: string };

/** A labeled case: what the lane picked, and what the person showed was right. Pointers only, never their words. */
export type Case = { job: string; at: string; about: Pointer[]; picked: string; right: string | null; from: "undo" | "not-this" | "short-list" };

/**
 * One of the lane's four numbers, as the app shows it. Nate's answer to lane-unset-numbers: "Each app shows its four
 * numbers as set or unset, with who signed and when." Unset says what the lane does until it is set.
 */
export type LaneNumber = { id: "cases" | "undo-limit" | "window" | "floor-limit"; name: string } & ({ state: "unset"; meanwhile: string } | { state: "set"; value: string; by: string; on: string });

type Closed = { at: string; undone: number; filed: number };
type Notice =
  | { kind: "file-line-closed"; job: string; at: string; undone: number; filed: number }
  | { kind: "floors-climbing"; job: string; at: string; failed: number; calls: number; windowed: boolean };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A day as a person reads it: Dec 4, 2026. */
function dayWords(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const month = MONTHS[(m ?? 0) - 1];
  return month && y && d ? `${month} ${d}, ${y}` : iso;
}
const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;

function shown<T>(id: LaneNumber["id"], name: string, n: { state: "unset" } | { state: "set"; value: T; signed: { by: string; on: string } }, value: (v: T) => string, meanwhile: string): LaneNumber {
  return n.state === "set" ? { id, name, state: "set", value: value(n.value), by: n.signed.by, on: dayWords(n.signed.on) } : { id, name, state: "unset", meanwhile };
}

const leave: Action = { id: "leave-it", verb: "Leave it", effect: { reach: "nothing" }, takeBack: { way: "none" } };
const reopenLine: Action = { id: "reopen-file-line", verb: "Reopen it", effect: { reach: "inside" }, takeBack: { way: "undo", how: "Close it again." } };
const lookAtLog: Action = { id: "look-at-call-log", verb: "Look at it", effect: { reach: "nothing" }, takeBack: { way: "none" } };

export function createLane(o: LaneOptions) {
  const log = callLog();
  const cases: Case[] = [];
  const filed = new Map<string, { about: string; answer: string; undone: boolean }[]>();
  const closed = new Map<string, Closed>();
  const notices = new Map<string, Notice>();
  const prints = new Map<string, Promise<string>>();
  const rules = o.lines.rules;
  const noun = o.noun ?? "job";
  if (!/^[a-z]+$/.test(noun)) throw new Error(`The lane's word for a job is one lowercase word, like rule. ${JSON.stringify(noun)} is not.`);

  for (const [job, list] of Object.entries(o.lists ?? {})) {
    const problems = listProblems(o.questions, job, list, noun);
    if (problems.length) throw new Error(`The questions file does not match the app's list. ${problems.join(". ")}.`);
  }

  const jobOf = (job: string) => {
    const j = o.questions.jobs[job];
    if (!j) throw new Error(`There is no ${noun} called ${job}.`);
    return j;
  };
  const actionOf = (id: string) => {
    const a = o.actions.find((x) => x.id === id);
    if (!a) throw new Error(`The app has no action called ${id}.`);
    return a;
  };
  const callOf = (job: string, answer: string): Call => {
    const c = jobOf(job).calls[answer];
    if (!c) throw new Error(`${job} has no call for ${answer}.`);
    return { says: c.says, action: actionOf(c.action) };
  };
  const printOf = (job: string) => {
    let p = prints.get(job);
    if (!p) {
      p = fingerprint(o.questions, job);
      prints.set(job, p);
    }
    return p;
  };
  const keyOf = (about: readonly Pointer[]) => about.map((p) => `${p.app}/${p.type}/${p.id}`).sort().join(" ");

  /** Whether each of a job's lines is open now. Every number Nate has not signed keeps its line closed. */
  async function lineState(job: string): Promise<LineState> {
    jobOf(job);
    const l: JobLines | undefined = o.lines.jobs[job];
    const call: string[] = [];
    if (!l?.call) call.push("It has no call line yet.");
    else {
      if (!l.signed) call.push("Nate has not signed it.");
      else if (l.signed.by !== o.lines.owner) call.push(`${l.signed.by} signed it. Only ${o.lines.owner} signs.`);
      if (o.lines.model !== MODELS.decide || l.evidence?.model !== MODELS.decide) call.push(`It was measured on another model. The lane is pinned to ${MODELS.decide}.`);
      if (l.evidence && l.evidence.questions !== (await printOf(job))) call.push("The questions have changed since it was measured.");
      if (rules.minCases.state === "unset") call.push("The fewest cases a line needs is not set.");
      else if (l.evidence && l.evidence.cases < rules.minCases.value.call) call.push(`It was measured on ${l.evidence.cases} cases. A call line needs ${rules.minCases.value.call}.`);
    }
    const file: string[] = [];
    if (!l?.file) file.push("It has no file line.");
    else {
      if (call.length) file.push("Its call line is closed.");
      if (rules.minCases.state === "unset") file.push("The fewest cases a line needs is not set.");
      else if (l.evidence && l.evidence.cases < rules.minCases.value.file) file.push(`It was measured on ${l.evidence.cases} cases. A file line needs ${rules.minCases.value.file}.`);
      // Row J7: the undo rate and its window are set per app in its Jev session. Until then no file line opens.
      if (rules.undoLimit.state === "unset") file.push("The undo limit is not set, so it could not close itself.");
      if (rules.window.state === "unset") file.push("The undo rate's window is not set, so it could not close itself.");
      const c = closed.get(job);
      if (c) file.push(`It closed itself: ${c.undone} of ${c.filed} filed were undone. Only ${o.lines.owner} reopens it.`);
    }
    return { call: { open: call.length === 0, why: call }, file: { open: file.length === 0, why: file } };
  }

  function record(job: string, started: number, asked: string, rest: Partial<Parameters<typeof log.add>[0]>) {
    log.add({ job, at: o.now(), asked, answered: null, tokensIn: null, tokensOut: null, costUsd: null, ms: Math.max(0, Date.now() - started), outcome: "floor", reason: null, band: null, ...rest });
  }

  function floorOf(job: string, reason: FloorReason): Decision {
    const j = jobOf(job);
    const [first, ...rest] = answersOf(j.question);
    if (!first) throw new Error(`${job} has no answers.`);
    if (failures.includes(reason)) {
      // Improvement 7: when failures climb, the owner hears. With the limit or its window unset, the warning is loud:
      // the first failure is heard. Either way it is one card per job that counts them, never one card per failure.
      const { failed, calls } = log.floorRate(job, rules.window);
      const heard = rules.floorLimit.state === "set" && rules.window.state === "set" ? failed / calls > rules.floorLimit.value : failed > 0;
      if (calls > 0 && heard) notices.set(`floors-climbing ${job}`, { kind: "floors-climbing", job, at: o.now(), failed, calls, windowed: rules.window.state === "set" });
    }
    return { job, floor: true, reason, band: j.floor.band, call: callOf(job, first), alternates: rest.slice(0, 4).map((a) => callOf(job, a)) };
  }

  return {
    /** The questions file this lane asks from, as a person wrote it. */
    questions: o.questions,
    log: log.all,
    cases: (): readonly Case[] => cases,
    lineState,

    /** Asks one job. It always answers: with the model's band when it can, and with the job's floor when it cannot. */
    async ask(job: string, state: Record<string, unknown>): Promise<Decision> {
      const j = jobOf(job);
      const started = Date.now();
      if (o.model === off || o.model.id === off.id) {
        record(job, started, "off", { reason: "off" });
        return floorOf(job, "off");
      }
      const lines = await lineState(job);
      const l = o.lines.jobs[job];
      if (!lines.call.open || !l?.call) {
        record(job, started, o.model.id, { reason: "line-closed" });
        return floorOf(job, "line-closed");
      }
      let raw: unknown;
      try {
        raw = await Promise.race([
          o.model.evaluate({ state, questions: buildQuestions(o.questions, job, noun), gateway: GATEWAY }),
          new Promise((_, no) => setTimeout(() => no(new Error("The model took too long.")), o.timeoutMs ?? 8000)),
        ]);
      } catch {
        record(job, started, o.model.id, { reason: "gateway" });
        return floorOf(job, "gateway");
      }
      const read = readAnswer(raw, job, j.question);
      const spend = { answered: read.answered, tokensIn: read.tokensIn, tokensOut: read.tokensOut, costUsd: read.costUsd };
      if (!read.ok) {
        record(job, started, o.model.id, { ...spend, reason: "missing-number" });
        return floorOf(job, "missing-number");
      }
      if (read.answered !== MODELS.decide) {
        record(job, started, o.model.id, { ...spend, reason: "not-pinned" });
        return floorOf(job, "not-pinned");
      }
      const open: OpenLines = { call: l.call, file: lines.file.open && l.file ? (l.file as Line) : null };
      const call = callOf(job, read.answer.pick);
      const b = band(read.answer, open, call.action);
      record(job, started, o.model.id, { ...spend, outcome: "ok", band: b });
      // Not this? opens the next two picks. An unsure card asks with them.
      const next = read.answer.ranked.filter((r) => r.answer !== read.answer.pick).slice(0, 2);
      return { job, floor: false, answer: read.answer, band: b, call, alternates: next.map((r) => callOf(job, r.answer)) };
    },

    /** Improvement 8 and row J7: every Undo, Not this?, and short-list pick is a labeled case, and Undo has a rate. */
    learn(e: Learned) {
      jobOf(e.job);
      const at = o.now();
      if (e.kind === "filed") {
        const list = filed.get(e.job) ?? [];
        list.push({ about: keyOf(e.about), answer: e.answer, undone: false });
        filed.set(e.job, list);
        return;
      }
      cases.push({ job: e.job, at, about: [...e.about], picked: e.answer, right: e.kind === "short-list" ? e.chosen : null, from: e.kind });
      if (e.kind !== "undo") return;
      const list = filed.get(e.job) ?? [];
      const hit = [...list].reverse().find((f) => f.about === keyOf(e.about) && f.answer === e.answer && !f.undone);
      if (hit) hit.undone = true;
      // The file line closes itself past the limit Nate sets, read over the latest filed picks. It tells him. With either
      // number unset no file line is open, so there is nothing to close.
      if (rules.undoLimit.state === "unset" || rules.window.state === "unset" || closed.has(e.job)) return;
      const latest = list.slice(-rules.window.value);
      const undone = latest.filter((f) => f.undone).length;
      if (latest.length && undone / latest.length > rules.undoLimit.value) {
        closed.set(e.job, { at, undone, filed: latest.length });
        notices.set(`file-line-closed ${e.job}`, { kind: "file-line-closed", job: e.job, at, undone, filed: latest.length });
      }
    },

    /** The undo rate for a job, over its window. With the window unset, over every filed pick so far. */
    undoRate(job: string): { undone: number; filed: number } {
      const list = filed.get(job) ?? [];
      const latest = rules.window.state === "set" ? list.slice(-rules.window.value) : list;
      return { undone: latest.filter((f) => f.undone).length, filed: latest.length };
    },

    /** The four numbers, as the app shows them: each set, with who signed and when, or unset and what that does. */
    numbers(): LaneNumber[] {
      return [
        shown("cases", "The fewest cases a line needs", rules.minCases, (c) => `${c.call} for a call line, ${c.file} for a file line`, "No line opens until it is set."),
        shown("undo-limit", "The undo limit", rules.undoLimit, (v) => `Past ${percent(v)} of filed picks undone, the file line closes itself`, "No file line opens until it is set."),
        shown("window", "The window", rules.window, (v) => `The latest ${v} filed picks, and the latest ${v} calls`, "No file line opens until it is set. The failure card counts every call so far."),
        shown("floor-limit", "The failure limit", rules.floorLimit, (v) => `Past ${percent(v)} of calls failing, the owner gets one card that counts them`, "The first failure is heard. One card counts every failure."),
      ];
    },

    /** Only the owner reopens a file line that closed itself. Its undo rate starts again. */
    reopen(job: string, who: Actor): { ok: boolean; says: string } {
      if (who.kind !== "person" || who.name !== o.lines.owner) return { ok: false, says: `Only ${o.lines.owner} reopens a file line.` };
      if (!closed.delete(job)) return { ok: false, says: "That file line is not closed." };
      filed.delete(job);
      notices.delete(`file-line-closed ${job}`);
      return { ok: true, says: "The file line is open again. Its undo rate starts over." };
    },

    /** Cards for the owner's own feed: a file line that closed itself, and a job whose failures climb. */
    ownerCards(): Card[] {
      return [...notices.values()].map((n): Card => {
        const j = jobOf(n.job);
        const about = [{ app: o.app, type: noun, id: n.job, label: j.about }];
        const evidence = [{ source: n.kind === "file-line-closed" ? "The undo rate" : "The call log", asOf: n.at, by: "system" as const, stale: false }];
        return n.kind === "file-line-closed"
          ? {
              id: `lane-closed-${n.job}`,
              kind: "lane",
              rank: 0,
              section: "decide",
              band: "likely",
              title: `The file line for ${j.about} closed itself. ${n.undone} of ${n.filed} filed were undone.`,
              about,
              evidence,
              rows: [],
              call: { says: "Leave it closed. WX asks before it does this again.", action: leave },
              alternates: [{ says: "Reopen the file line. Only you can.", action: reopenLine }],
            }
          : {
              id: `lane-floors-${n.job}`,
              kind: "lane",
              rank: 0,
              section: "decide",
              band: "likely",
              title: `${j.about}: the model failed on ${n.failed} of ${n.windowed ? "the last " : ""}${n.calls} calls${n.windowed ? "" : " so far"}. Each time, the ${noun} showed its floor.`,
              about,
              evidence,
              rows: [],
              call: { says: `Leave the ${noun} on. It shows its floor until the model answers again.`, action: leave },
              alternates: [{ says: "Look at the call log.", action: lookAtLog }],
            };
      });
    },
  };
}

export type Lane = ReturnType<typeof createLane>;
