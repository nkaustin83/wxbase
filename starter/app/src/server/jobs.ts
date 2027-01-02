// The made-up jobs, and the engine behind the page. It runs here, on the server. Swap it for your own.
//
// `me` is who the server says is signed in. What the page says about who is asking never comes this far. Every read and every change
// names `me.id`, so a person who asks for the id of somebody else's job is told that it is gone.
import { type Act, type Action, type Actor, type Card, type EntityView, type Evidence, type Feed, type Found, findIn, formProblem, type Glance, Gone, type HistoryEntry, type Outcome, type Pointer, prepare, type ProgressEvent, type Ref, type Result, type Run, said, type Search, type Sentence } from "@wxbase/contracts";
import { app } from "@/wx/app";
import { ADD, CLEAR, FINISH, JOBS, OPEN } from "@/wx/names";
import { db, type Tables } from "./db";

/** What a new person finds: three example jobs of their own, or an empty page that says what to do. */
export const START_WITH: "examples" | "empty" = "examples";

const YOU = "you";
const EXAMPLES = [
  { name: "Paint the front door", says: "Say which color. The painter comes on Friday.", waits_on: YOU, days: 2 },
  { name: "Order two new keys", says: "Ben has the old one.", waits_on: "Ben", days: 1 },
  { name: "Fix the back gate", says: "Nobody has it yet.", waits_on: "", days: 0 },
];
/** The most jobs one person may keep, and the longest name of one. What a page sends is never trusted to stop by itself. */
const MOST = 1000;
const LONGEST = 200;
/** How much of the past is shown. */
const LINES = 200;

type Person = Extract<Actor, { kind: "person" }>;
type Job = Tables["job"];
type State = Job["state"];
type Moved = { id: string; from: State; to: State }[];

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();
const isPerson = (me: Person): Person => ({ kind: "person", id: me.id, name: me.name });

/** A pointer with its words. Everything the page can open is one of these. */
const jobRef = (j: Job): Ref => ({ app: app.id, type: "job", id: j.id, label: j.name });
const evidence = (): Evidence[] => [{ source: "Your jobs", asOf: now(), by: "system", stale: false }];
const days = (since: string) => Math.floor((Date.now() - Date.parse(since)) / 86_400_000);
const ago = (since: string) => (days(since) < 1 ? "today" : days(since) === 1 ? "1 day" : `${days(since)} days`);
const where = (j: Job) => (j.state === "finished" ? "Finished" : j.waits_on ? `Waiting on ${j.waits_on}, ${ago(j.since)}` : "Nobody has it");

export async function giveExamples(person: string) {
  if (START_WITH !== "examples") return;
  const rows = EXAMPLES.map(({ days: n, ...j }) => ({ ...j, id: newId(), person, since: new Date(Date.now() - n * 86_400_000).toISOString(), state: "open" as const, example: 1 }));
  await db().insertInto("job").values(rows).execute();
}

const jobsOf = (me: Person) => db().selectFrom("job").selectAll().where("person", "=", me.id).where("state", "!=", "gone").orderBy("since", "desc").execute();
const openOf = async (me: Person) => (await jobsOf(me)).filter((j) => j.state === "open");
const didBy = async (me: Person) => (await db().selectFrom("did").selectAll().where("person", "=", me.id).orderBy("at", "desc").limit(LINES).execute()).reverse();

const listView = (ref: Ref, shown: readonly Job[]): EntityView => ({
  ref,
  title: ref.label,
  crumb: [],
  badges: [],
  sections: shown.length ? [{ rows: shown.map((j) => ({ id: j.id, label: j.name, value: where(j), opens: jobRef(j) })) }] : [],
  actions: ref.id === JOBS.id ? [ADD.id] : [],
  evidence: evidence(),
});

// ---------- What the page reads ----------

/** What a pointer points at. Everything a row, a card or a figure names has to answer here. `Gone` is for what is not there. */
export async function resolve(me: Person, p: Pointer): Promise<EntityView> {
  const jobs = await jobsOf(me);
  if (p.type === "list" && p.id === JOBS.id) return listView(JOBS, jobs);
  if (p.type === "list" && p.id === OPEN.id) return listView(OPEN, jobs.filter((j) => j.state === "open"));
  const j = jobs.find((x) => p.type === "job" && x.id === p.id);
  if (!j) throw new Gone();
  const open = j.state === "open";
  return {
    ref: jobRef(j),
    title: j.name,
    // A plain fact with nothing behind it goes here, in words. A row is only for what opens something.
    says: open ? `${j.says} ${where(j)}.` : "It is finished.",
    crumb: [JOBS],
    work: open ? "ready" : "finished",
    badges: open ? [] : [{ label: "Finished", tone: "good" }],
    sections: [],
    actions: open ? [FINISH.id] : [],
    evidence: evidence(),
  };
}

export async function actions(me: Person, on: readonly Pointer[]): Promise<Action[]> {
  if (on.length !== 1 || !on[0]) return [];
  if (on[0].type === "list") return on[0].id === JOBS.id ? [ADD] : [];
  return (await openOf(me)).some((j) => j.id === on[0]?.id) ? [FINISH] : [];
}

/** What needs this person. Leave the last full stop off a card's title: the page adds it. */
export async function feed(me: Person): Promise<Feed> {
  const jobs = await jobsOf(me);
  const cards: Card[] = jobs
    .filter((j) => j.state === "open" && j.waits_on === YOU)
    .map((j, rank) => ({ id: j.id, kind: "job", rank, section: "decide", band: "likely", since: j.since, title: said(j.name, jobRef(j)), about: [jobRef(j)], call: { says: j.example ? j.says : `Finish “${j.name}” when it is done.`, action: FINISH }, alternates: [], rows: [], evidence: evidence() }));
  // Until they have added one, the page asks for it. The button opens the form, here on the card.
  if (!jobs.some((j) => !j.example)) cards.push({ id: "first-job", kind: "job", rank: cards.length, section: "decide", band: "likely", title: "A job of your own", about: [JOBS], call: { says: "Add your first job. Nobody else who signs in can see it.", action: ADD }, alternates: [], rows: [], evidence: evidence() });
  return { app: app.id, asOf: now(), cards };
}

/** How many of the jobs here are examples, so the page can say so and offer to clear them. */
export async function examples(me: Person): Promise<"none" | "some" | "all"> {
  const jobs = await jobsOf(me);
  const n = jobs.filter((j) => j.example).length;
  return !n ? "none" : n < jobs.length ? "some" : "all";
}

/** A figure is read as its number and then its label, like "3 open jobs". It opens what it counts. */
export async function glance(me: Person): Promise<Glance[]> {
  const open = await openOf(me);
  const mine = open.filter((j) => j.waits_on === YOU).length;
  return [{ label: open.length === 1 ? "Open job" : "Open jobs", value: open.length, reading: mine ? `${mine} ${mine === 1 ? "waits" : "wait"} on you` : "none waits on you", opens: OPEN }];
}

export async function search(me: Person, ask: Search): Promise<Found> {
  const found = findIn(prepare((await jobsOf(me)).map((j) => ({ label: j.name, ref: jobRef(j) }))), ask.words);
  if (!found.length) return { kinds: [], hits: [] };
  return { kinds: [{ kind: "job", words: "Jobs", count: found.length }], hits: found.slice(0, ask.per).map((f) => ({ ref: f.thing.ref, kind: "job", matched: f.match.matched })) };
}

// ---------- What a person does ----------

const came = (says: Sentence, effect: Result["effect"]): Result => ({ says, evidence: evidence(), assumptions: [], changes: [], effect });
const no = (why: string): Outcome => ({ outcome: "refused", why });

/** Moves jobs from one state to another and writes the line that says so, both or neither. False when one was not as it was thought to be. */
async function move(me: Person, line: { says: Sentence; run: string; act: Act | null; moved: Moved; undoes?: string }, made?: Job): Promise<boolean> {
  const missed = new Error("missed");
  try {
    await db()
      .transaction()
      .execute(async (t) => {
        if (made) await t.insertInto("job").values(made).execute();
        for (const m of line.moved) {
          const r = await t.updateTable("job").set({ state: m.to }).where("person", "=", me.id).where("id", "=", m.id).where("state", "=", m.from).executeTakeFirst();
          if (Number(r.numUpdatedRows) !== 1) throw missed;
        }
        if (line.undoes) {
          const r = await t.updateTable("did").set({ undone: 1 }).where("person", "=", me.id).where("id", "=", line.undoes).where("undone", "=", 0).executeTakeFirst();
          if (Number(r.numUpdatedRows) !== 1) throw missed;
        }
        await t
          .insertInto("did")
          .values({ id: newId(), person: me.id, at: now(), run: line.run, says: JSON.stringify(line.says), act: line.act && JSON.stringify(line.act), moved: JSON.stringify(line.moved), undone: 0 })
          .execute();
      });
    return true;
  } catch (e) {
    if (e === missed) return false;
    throw e;
  }
}

/** Do it, and say what came of it: done, or refused with the reason in plain words. */
export async function act(me: Person, { request, caller }: Act): Promise<Outcome> {
  // Whoever the page says is asking, the line names who is signed in.
  const mine: Act = { request, caller: { ...caller, who: isPerson(me) } };
  const target = request.targets[0];
  const done = async (says: Sentence, moved: Moved, made?: Job): Promise<Outcome> => {
    const run = newId();
    return (await move(me, { says, run, act: mine, moved }, made)) ? { outcome: "done", run, result: came(says, "happened") } : no("It is not as this page shows it. Look again.");
  };

  if (request.action === ADD.id) {
    const wrong = formProblem(ADD.form, request.inputs);
    if (wrong) return no(wrong.says);
    const name = String(request.inputs["name"]).trim();
    if (name.length > LONGEST) return no(`That is ${name.length} characters, and a name has ${LONGEST} at most.`);
    if ((await jobsOf(me)).length >= MOST) return no(`You have ${MOST} jobs here, and this app keeps no more.`);
    const job: Job = { id: newId(), person: me.id, name, says: "You added it.", waits_on: YOU, since: now(), state: "gone", example: 0 };
    return done(said(`${name} is added.`, jobRef(job)), [{ id: job.id, from: "gone", to: "open" }], job);
  }
  if (request.action === FINISH.id) {
    const j = (await jobsOf(me)).find((x) => target?.type === "job" && x.id === target.id);
    if (!j) return no("That job is gone.");
    if (j.state !== "open") return no("It is finished already.");
    return done(said(`${j.name} is finished.`, jobRef(j)), [{ id: j.id, from: "open", to: "finished" }]);
  }
  if (request.action === CLEAR.id) {
    const moved = (await jobsOf(me)).filter((j) => j.example).map((j) => ({ id: j.id, from: j.state, to: "gone" as const }));
    return moved.length ? done("The examples are cleared.", moved) : no("There are no examples here.");
  }
  return no("This app can't do that.");
}

export async function undo(me: Person, line: string): Promise<Outcome> {
  const h = (await didBy(me)).find((x) => x.id === line);
  const moved = h ? (JSON.parse(h.moved) as Moved) : [];
  const names = new Map((await db().selectFrom("job").select(["id", "name"]).where("person", "=", me.id).execute()).map((j) => [j.id, j.name]));
  if (!h?.act || h.undone || !moved.length) return no("There is nothing to take back.");
  const name = names.get(moved[0]?.id ?? "") ?? "It";
  const says = moved.length > 1 ? "The examples are back." : moved[0]?.from === "gone" ? `${name} is taken out again.` : `${name} is open again.`;
  const back = moved.map((m) => ({ id: m.id, from: m.to, to: m.from }));
  return (await move(me, { says, run: h.run, act: null, moved: back, undoes: h.id })) ? { outcome: "done", run: h.run, result: came(says, "undone") } : no("It has changed since, so it can't be taken back.");
}

// ---------- What was done. Each act is a run with one step, and its line in the history names it. ----------

type Did = Tables["did"];
const words = (d: Did) => JSON.parse(d.says) as Sentence;
const runOf = (d: Did): Run => ({ id: d.run, title: words(d), stage: "done", trouble: { trouble: "none" }, effect: d.undone ? "undone" : "happened" });

/** Given a job, only what happened to that one. Given a list, or nothing, all of it. `act` and `takeBack` on a line are what put Undo beside it. */
export async function history(me: Person, about?: Pointer): Promise<HistoryEntry[]> {
  const all = (await didBy(me)).filter((d) => about?.type !== "job" || (JSON.parse(d.moved) as Moved).some((m) => m.id === about?.id));
  return all.map((d) => ({ id: d.id, at: d.at, who: isPerson(me), did: words(d), run: d.run, ...(d.act ? { act: JSON.parse(d.act) as Act } : {}), takeBack: d.act && !d.undone ? { way: "undo", how: "It is as it was." } : { way: "none" } }));
}
export const runs = async (me: Person): Promise<Run[]> => (await didBy(me)).filter((d) => d.act).map(runOf);
const oneRun = async (me: Person, id: string): Promise<Did> => {
  const d = (await didBy(me)).find((x) => x.act && x.run === id);
  if (!d) throw new Gone();
  return d;
};
export const run = async (me: Person, id: string): Promise<Run> => runOf(await oneRun(me, id));
export async function events(me: Person, id: string): Promise<ProgressEvent[]> {
  const d = await oneRun(me, id);
  return [{ run: id, seq: 0, at: d.at, stage: "done", says: words(d) }];
}
