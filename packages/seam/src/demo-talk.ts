// The demo app's channels and threads, row S7e, step 1.18. It keeps every line, every thread, and each person's last
// read, so unread is the app's to say, not the browser's. With a store, the lab keeps them across a reload. Without one,
// they live in memory. No sign-in and no server, row S25: the lab's other people are the example's.
import { type Actor, type Asking, Channel, Gone, Heard, inThread, Landed, Line, namesPerson, type Person, type Pointer, Post, Posted, type Ref, sameActor, Thread, textOf } from "@wxbase/contracts";
import type { ExampleData, SeedLine } from "./example";

/**
 * Where the demo app keeps its talk between visits. The lab gives it the browser's storage. watch: called when someone
 * else wrote it, like another tab, so the app reads it again and tells whoever may see what landed.
 */
export type TalkStore = { read(): unknown; write(value: unknown): void; watch?(changed: () => void): () => void };

type Kept = { threads: Thread[]; lines: Line[]; seen: Record<string, Record<string, string>> };

const keyOf = (p: Pointer) => `${p.app}/${p.type}/${p.id}`;
const onOf = (l: Line): Ref | null => ("record" in l.to ? l.to.record : null);
const time = (s: string) => Date.parse(s);

/** A kept copy, if it is all still in the contract. Anything else starts over from the example. */
function readKept(v: unknown, seeded: () => Kept): Kept | null {
  if (!v || typeof v !== "object") return null;
  const { lines, seen, threads } = v as { lines?: unknown; seen?: unknown; threads?: unknown };
  if (!Array.isArray(lines) || !seen || typeof seen !== "object") return null;
  const parsed = lines.map((l) => Line.safeParse(l));
  if (parsed.some((p) => !p.success)) return null;
  for (const marks of Object.values(seen)) {
    if (!marks || typeof marks !== "object" || Object.values(marks).some((at) => typeof at !== "string" || Number.isNaN(time(at)))) return null;
  }
  const kept = parsed.flatMap((p) => (p.success ? [p.data] : []));
  // A copy kept before threads came gets the example's threads and the lines it lacks, and keeps every line it had.
  if (threads === undefined) {
    const s = seeded();
    return { threads: s.threads, lines: [...kept, ...s.lines.filter((l) => !kept.some((k) => k.id === l.id))], seen: seen as Kept["seen"] };
  }
  if (!Array.isArray(threads)) return null;
  const ts = threads.map((t) => Thread.safeParse(t));
  if (ts.some((t) => !t.success)) return null;
  return { threads: ts.flatMap((t) => (t.success ? [t.data] : [])), lines: kept, seen: seen as Kept["seen"] };
}

/**
 * A line Find may find, row S27 from step 1.18: its words, who said it, and its channel's record or its thread.
 */
export type Sayable = { id: string; words: string; by: Actor; at: string; on: Ref };

export type DemoTalk = {
  post(post: Post): Promise<Posted>;
  talk(asking: Asking, on: Pointer): Promise<Channel>;
  seen(asking: Asking, on: Pointer, at: string): Promise<void>;
  heard(asking: Asking): Promise<Heard>;
  /** Every line this person may see, by its words as they are now. A removed line has none to find. */
  sayable(who: Actor): Sayable[];
  /** Tells this person when a line lands where they may see it. Returns the way to stop. */
  landed(asking: Asking, tell: (l: Landed) => void): () => void;
};

/**
 * titleOf: a record's name, or null when it is gone. The demo app's records with a channel are its items and its top
 * record, row S7e: "The top record has one too."
 */
export function demoTalk(o: { app: string; data: ExampleData; now: () => string; store?: TalkStore | undefined; owner?: string | undefined; titleOf: (p: { type: string; id: string }) => string | null }): DemoTalk {
  const person = (id: string): Person => ({ kind: "person", id, name: o.data.people.find((p) => p.id === id)?.name ?? id });
  const recordOf = (p: { type: string; id: string }, label?: string): Ref => ({ app: o.app, type: p.type, id: p.id, label: o.titleOf(p) ?? label ?? p.id });
  const seedRecord = (on: string) => (on === "top" ? { type: "top", id: o.data.top.id } : { type: "item", id: on });
  const threadRef = (t: Thread): Ref => ({ app: o.app, type: "thread", id: t.id, label: t.title });
  const talkKey = (l: Line) => ("record" in l.to ? keyOf(l.to.record) : `${o.app}/thread/${l.to.thread}`);
  const fromSeed = (s: SeedLine): Line =>
    Line.parse({
      id: s.id,
      to: s.thread !== undefined ? { thread: s.thread } : { record: recordOf(seedRecord(s.on ?? ""), s.label) },
      // The agent's seeded line acted for the person who asked it, by their name, row S7b.
      by: s.agentFor !== undefined ? { kind: "agent", name: "WX", actingFor: person(s.agentFor).name, actingForId: s.agentFor } : person(s.by),
      ...(s.asks ? { asks: true } : {}),
      ...(s.answers === undefined ? {} : { answers: s.answers }),
      at: s.at,
      words: s.words,
      names: (s.names ?? []).map(person),
      ...(s.replyTo === undefined ? {} : { replyTo: s.replyTo }),
      was: s.was ?? [],
      ...(s.removed === undefined ? {} : { removed: s.removed }),
    });
  const seeded = (): Kept => {
    const seen: Kept["seen"] = {};
    for (const s of o.data.talk.seen) seen[s.who] = { ...seen[s.who], [keyOf(recordOf(seedRecord(s.on)))]: s.at };
    const threads = o.data.talk.threads.map((t) => Thread.parse({ id: t.id, title: t.title, about: t.about.map((i) => recordOf({ type: "item", id: i })), people: t.people.map(person), by: person(t.by), at: t.at }));
    return { threads, lines: o.data.talk.lines.map(fromSeed), seen };
  };
  const kept: Kept = readKept(o.store?.read(), seeded) ?? seeded();
  // Who listens for what lands, row S7e. Each hears only talk they may see.
  const ears = new Set<{ who: Actor; tell: (l: Landed) => void }>();
  /** Tells each listener who may see these lines that they landed. Never their words. */
  const announce = (lines: readonly Line[]) => {
    for (const l of lines) {
      const on = onOf(l);
      const t = "thread" in l.to ? threadOf(l.to.thread) : undefined;
      const about = on ? recordOf(on, on.label) : t ? threadRef(t) : null;
      if (!about) continue;
      for (const ear of ears) if (sees(l, ear.who)) ear.tell(Landed.parse({ on: about, line: l.id }));
    }
  };
  /** Keeps the talk, and tells whoever may see it what landed. */
  const save = (...landed: Line[]) => {
    o.store?.write(kept);
    announce(landed);
  };
  // Someone else wrote the kept talk, like another tab. Read it again, so a line said here after it keeps theirs, and
  // tell whoever may see each line that is new or changed.
  o.store?.watch?.(() => {
    const fresh = readKept(o.store?.read(), seeded);
    if (!fresh) return;
    const had = new Map(kept.lines.map((l) => [l.id, JSON.stringify(l)]));
    kept.threads = fresh.threads;
    kept.lines = fresh.lines;
    kept.seen = fresh.seen;
    announce(fresh.lines.filter((l) => had.get(l.id) !== JSON.stringify(l)));
  });

  const hasChannel = (p: Pointer) => p.app === o.app && (p.type === "item" || p.type === "top");
  const exists = (p: Pointer) => hasChannel(p) && o.titleOf(p) !== null;
  const threadOf = (id: string) => kept.threads.find((t) => t.id === id);
  /** Whether this person may see a line: anyone sees a channel's, and only its people see a thread's. */
  const sees = (l: Line, who: Actor) => ("record" in l.to ? true : !!threadOf(l.to.thread) && inThread(threadOf(l.to.thread) as Thread, who));
  /** Step 1.66, door 23: the demo app's owner, when the lab or a test names one. */
  const isOwner = (who: Actor) => who.kind === "person" && o.owner !== undefined && who.id === o.owner;
  /** A removed line keeps its words only for its author. Nate's answer, Dec 5, and the report says who reads them. */
  const asSeenBy = (l: Line, who: Actor): Line => {
    // Door 23: the demo app's owner may remove any line they see. With no owner, a line says nothing of it.
    if (!l.removed) return isOwner(who) && !sameActor(l.by, who) ? { ...l, removable: true } : l;
    if (sameActor(l.by, who)) return l;
    const { words: _gone, ...rest } = l;
    return { ...rest, was: [] };
  };
  const seenAt = (who: Actor, key: string) => (who.kind === "person" ? (kept.seen[who.id]?.[key] ?? null) : null);
  const markSeen = (who: Actor, key: string, at: string) => {
    if (who.kind !== "person") return;
    const was = kept.seen[who.id]?.[key];
    if (was && time(was) >= time(at)) return;
    kept.seen[who.id] = { ...kept.seen[who.id], [key]: at };
  };
  /** Nate's answer: answering it in its channel or thread takes a line off the count. A reply to it, or any later line of yours there. */
  const answered = (l: Line, who: Actor) => kept.lines.some((m) => m.id !== l.id && sameActor(m.by, who) && talkKey(m) === talkKey(l) && time(m.at) >= time(l.at));
  const refuse = (why: string): Posted => Posted.parse({ posted: false, why });
  /** Only a thread's people see it, so a line there names only them. */
  const outside = (t: Thread, names: readonly Person[]) => names.some((n) => !t.people.some((p) => p.id === n.id));

  return {
    async post(input) {
      const p = Post.parse(input);
      const who = p.caller.who;
      const now = o.now();
      if (p.line.do === "start") {
        const s = p.line;
        if (who.kind !== "person") return refuse("A person starts a thread.");
        const had = threadOf(s.thread.id);
        if (had) {
          // A retry of a thread already started gives back its first line, never a second thread.
          const first = kept.lines.find((l) => l.id === s.id);
          return had.by.id === who.id && first ? Posted.parse({ posted: true, line: first }) : refuse("That thread is someone else's.");
        }
        if (s.thread.about.some((r) => !exists(r))) return refuse("One of its records is gone, so it cannot start a thread.");
        const people = [who, ...s.thread.people.filter((x, i, all) => x.id !== who.id && all.findIndex((y) => y.id === x.id) === i)];
        if (people.length < 2) return refuse("Pick at least one person besides you.");
        const thread = Thread.parse({ id: s.thread.id, title: s.thread.title, about: s.thread.about.map((r) => recordOf(r)), people, by: who, at: now });
        if (outside(thread, s.names)) return refuse("Only its people see a thread. Name someone in it.");
        const line = Line.parse({ id: s.id, to: { thread: thread.id }, by: who, at: now, words: s.words, names: s.names, was: [] });
        kept.threads.push(thread);
        kept.lines.push(line);
        markSeen(who, talkKey(line), now);
        save(line);
        return Posted.parse({ posted: true, line });
      }
      if (p.line.do === "record") {
        // Step 1.42, row S7e: a chat saved as a record. A thread with every line of the chat, as it was said. Each of the
        // person's lines asked the agent, and each of the agent's lines answers the last one before it, for them.
        const s = p.line;
        if (who.kind !== "person") return refuse("Only a person saves this as a record.");
        const had = threadOf(s.thread.id);
        if (had) {
          const first = kept.lines.find((l) => l.id === s.lines[0]?.id);
          return had.by.id === who.id && first ? Posted.parse({ posted: true, line: first }) : refuse("That thread is someone else's.");
        }
        if (s.thread.about.some((r) => !exists(r))) return refuse("One of its records is gone, so this cannot go on it.");
        if (s.lines.some((l) => kept.lines.some((k) => k.id === l.id))) return refuse("Part of this is already on a record.");
        if (s.lines[0]?.who !== "you") return refuse("It starts with the agent's line, not yours, so it cannot go on a record as it is.");
        const people = [who, ...s.thread.people.filter((x, i, all) => x.id !== who.id && all.findIndex((y) => y.id === x.id) === i)];
        const thread = Thread.parse({ id: s.thread.id, title: s.thread.title, about: s.thread.about.map((r) => recordOf(r)), people, by: who, at: now, fromChat: true });
        let asked = "";
        const lines = s.lines.map((c) => {
          if (c.who === "you") asked = c.id;
          return Line.parse({
            id: c.id,
            to: { thread: thread.id },
            by: c.who === "you" ? who : { kind: "agent", name: s.agent, actingFor: who.name },
            at: c.at,
            words: c.words,
            names: [],
            was: [],
            ...(c.who === "you" ? { asks: true } : { answers: asked }),
          });
        });
        kept.threads.push(thread);
        kept.lines.push(...lines);
        markSeen(who, `${o.app}/thread/${thread.id}`, now);
        save(...lines);
        return Posted.parse({ posted: true, line: lines[0] });
      }
      if (p.line.do === "say") {
        const s = p.line;
        // A retry of a line already said gives back that line, never a second one.
        const had = kept.lines.find((l) => l.id === s.id);
        if (had) return sameActor(had.by, who) ? Posted.parse({ posted: true, line: asSeenBy(had, who) }) : refuse("That line is someone else's.");
        // Row S7e: the agent answers only when a person asks it there, for the person who asked, once.
        const asked = s.answers === undefined ? undefined : kept.lines.find((l) => l.id === s.answers);
        if (who.kind === "agent") {
          if (!asked?.asks || asked.removed) return refuse("The agent answers only a line that asks it.");
          if (asked.by.name !== who.actingFor) return refuse("The agent answers for the person who asked it.");
        }
        let to: Line["to"];
        if ("thread" in s.to) {
          const t = threadOf(s.to.thread);
          // The agent says a line in a thread only to answer one of its people there.
          if (!t || (!inThread(t, who) && !(who.kind === "agent" && asked && talkKey(asked) === `${o.app}/thread/${t.id}`))) return refuse("Only its people say lines in a thread.");
          if (outside(t, s.names)) return refuse("Only its people see a thread. Name someone in it.");
          to = { thread: t.id };
        } else {
          const on = s.to.record;
          if (!hasChannel(on)) return refuse("That has no channel in the demo app.");
          if (!exists(on)) return refuse("Its record is gone, so its channel is read only.");
          to = { record: recordOf(on) };
        }
        const key = "record" in to ? keyOf(to.record) : `${o.app}/thread/${to.thread}`;
        if (s.replyTo !== undefined) {
          const parent = kept.lines.find((l) => l.id === s.replyTo);
          if (!parent || talkKey(parent) !== key) return refuse("That line is not in this channel.");
          if (parent.replyTo !== undefined) return refuse("Replies are one level deep. Reply to the line it answers.");
        }
        if (asked && talkKey(asked) !== key) return refuse("The agent answers in the talk it was asked in.");
        // It answers an ask once. Asked again, it gives back the answer it gave.
        const done = asked && kept.lines.find((l) => l.answers === asked.id);
        if (done) return Posted.parse({ posted: true, line: done });
        const line = Line.parse({
          id: s.id,
          to,
          by: who,
          at: now,
          words: s.words,
          names: s.names,
          ...(s.replyTo === undefined ? {} : { replyTo: s.replyTo }),
          was: [],
          ...(s.asks ? { asks: true } : {}),
          ...(s.answers === undefined ? {} : { answers: s.answers }),
        });
        kept.lines.push(line);
        // What you said yourself, you have read.
        markSeen(who, key, now);
        save(line);
        return Posted.parse({ posted: true, line });
      }
      // Narrowed here, so the line's id reads inside the search below.
      const edit = p.line;
      const at = kept.lines.findIndex((l) => l.id === edit.id);
      const l = kept.lines[at];
      if (!l) return refuse("That line is not here any more.");
      const mine = sameActor(l.by, who);
      // Step 1.66, door 23: the owner may remove a line they see. Only its author ever changes one.
      if (!mine && !(p.line.do === "remove" && isOwner(who) && sees(l, who))) return refuse(p.line.do === "change" ? "Only its author can change a line." : "Only its author can remove a line.");
      if (l.removed) return refuse("That line was removed.");
      const on = onOf(l);
      if (on && !exists(on)) return refuse("Its record is gone, so its channel is read only.");
      let next: Line;
      if (p.line.do === "change") {
        const t = "thread" in l.to ? threadOf(l.to.thread) : undefined;
        if (t && outside(t, p.line.names)) return refuse("Only its people see a thread. Name someone in it.");
        // Its old words stay one press away, Nate's answer. Words a removed line kept for its author stay with it.
        next = Line.parse({ ...l, words: p.line.words, names: p.line.names, was: l.words === undefined ? l.was : [...l.was, { words: l.words, at: now }] });
      } else {
        next = Line.parse({ ...l, removed: now, ...(mine ? {} : { removedBy: who }) });
      }
      kept.lines[at] = next;
      save(next);
      return Posted.parse({ posted: true, line: asSeenBy(next, who) });
    },

    async talk({ who }, on) {
      if (on.app === o.app && on.type === "thread") {
        const t = threadOf(on.id);
        if (!t) throw new Gone("That thread is not in the demo app.");
        if (!inThread(t, who)) throw new Gone("Only its people see a thread.");
        const lines = kept.lines.filter((l) => "thread" in l.to && l.to.thread === t.id);
        return Channel.parse({ on: threadRef(t), thread: t, gone: false, lines: lines.map((l) => asSeenBy(l, who)), seen: seenAt(who, keyOf(on)) });
      }
      if (!hasChannel(on)) throw new Gone("That has no channel in the demo app.");
      const lines = kept.lines.filter((l) => {
        const r = onOf(l);
        return !!r && keyOf(r) === keyOf(on);
      });
      const gone = !exists(on);
      if (gone && !lines.length) throw new Gone("That is not an item in the demo app.");
      const first = lines[0] && onOf(lines[0]);
      return Channel.parse({ on: recordOf(on, first?.label), gone, lines: lines.map((l) => asSeenBy(l, who)), seen: seenAt(who, keyOf(on)) });
    },

    async seen({ who }, on, at) {
      markSeen(who, keyOf(on), at);
      save();
    },

    async heard({ who }) {
      const talks = new Map<string, { on: Ref; lines: Line[]; gone: boolean; from: string }>();
      for (const l of kept.lines) {
        const r = onOf(l);
        if (!r) continue;
        const c = talks.get(keyOf(r)) ?? { on: recordOf(r, r.label), lines: [], gone: !exists(r), from: l.at };
        c.lines.push(l);
        talks.set(keyOf(r), c);
      }
      const threads = kept.threads.filter((t) => inThread(t, who));
      for (const t of threads) talks.set(keyOf(threadRef(t)), { on: threadRef(t), lines: kept.lines.filter((l) => "thread" in l.to && l.to.thread === t.id), gone: false, from: t.at });
      const talk = [...talks.values()].map((c) => {
        const read = seenAt(who, keyOf(c.on));
        const last = c.lines.reduce((m, l) => (time(l.at) > time(m) ? l.at : m), c.from);
        return { on: c.on, unread: c.lines.some((l) => !sameActor(l.by, who) && (read === null || time(l.at) > time(read))), gone: c.gone, last };
      });
      const named = kept.lines.filter((l) => !l.removed && sees(l, who) && namesPerson(l, who) && !answered(l, who)).map((l) => asSeenBy(l, who));
      return Heard.parse({ talk, named, threads });
    },

    landed({ who }, tell) {
      const ear = { who, tell };
      ears.add(ear);
      return () => {
        ears.delete(ear);
      };
    },

    sayable(who) {
      const out: Sayable[] = [];
      for (const l of kept.lines) {
        // Only what this person may see: a thread's lines are its people's. Old words stay behind their one press.
        if (l.removed || l.words === undefined || !sees(l, who)) continue;
        const r = onOf(l);
        const t = "thread" in l.to ? threadOf(l.to.thread) : undefined;
        const on = r ? recordOf(r, r.label) : t ? threadRef(t) : null;
        if (on) out.push({ id: l.id, words: textOf(l.words), by: l.by, at: l.at, on });
      }
      return out;
    },
  };
}
