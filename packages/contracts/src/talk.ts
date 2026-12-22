// Channels and threads, row S7e, step 1.18. Nate's words, Dec 5: "When I say chat, I mean app and work item specific
// chat. Something accountable to a business/record hitting item." And: "Every line answers to a record, a set of
// records, the top record, or the company. A line that answers to none of those fails." His answers: people and the
// agent post; replies, one level deep; a line that names you joins Needs you; a line's author can change it, and its
// old words stay one press away; a removed line leaves "Removed by its author"; words and mentions, no files yet.
// On screen the words are channel, thread, and replies.
import { z } from "zod";
import { Caller } from "./action";
import { Actor, Id, Person, Pointer, Ref, Sentence, textOf, When, Words } from "./base";

/**
 * What a line answers to: a record, whose channel it is in, or a thread, which answers to its own set of records. The
 * top record is a record. Row S7e: a line that answers to none of those fails. No company General yet.
 */
export const AnswersTo = z.union([z.strictObject({ record: Ref }), z.strictObject({ thread: Id })], {
  error: "a line answers to a record or a thread. A line that answers to nothing fails",
});
export type AnswersTo = z.infer<typeof AnswersTo>;

/** Words a line had before its author changed them, and when it was changed. */
export const Was = z.strictObject({ words: Sentence, at: When });
export type Was = z.infer<typeof Was>;

/** The people a line names are named in its words, as @ and their name, so a name never hides. */
const nameMissing = (words: Sentence, names: readonly Person[]) => names.findIndex((p) => !textOf(words).includes(`@${p.name}`));
/** Only people and the agent say lines. A model never writes, row J10, and a rule or the app has no talk. */
const talks = (a: Actor) => a.kind === "person" || a.kind === "agent";

/**
 * One line, in a channel or a thread. It names who said it from the one list, row S7b. A line from the agent names who
 * it acted for, by the agent's own shape. It carries words and mentions, and no files in step 1.18, Nate's answer.
 */
export const Line = z
  .strictObject({
    id: Id,
    to: AnswersTo,
    by: Actor,
    at: When,
    /** Its words. Missing only when it was removed and the one reading it is not its author. */
    words: Sentence.optional(),
    /** The people it names. A line that names you joins your Needs you. */
    names: z.array(Person),
    /** The line it replies to. Replies are one level deep, so a reply has none of its own. */
    replyTo: Id.optional(),
    /** Its old words, oldest first, each one press away. Empty until its author changes it. */
    was: z.array(Was),
    /** When its author removed it. It stays in its place and says "Removed by its author". */
    removed: When.optional(),
    /** Step 1.66, Lines' door 23: who removed it, when that is not its author. Then it says "Removed by the owner". */
    removedBy: Actor.optional(),
    /**
     * Step 1.66, Lines' door 23, Nate's pick, Dec 19: "The app says who may remove a line". Whether the one reading it may
     * remove it. Left out: only its author may, as before. It offers the press. The app's post still decides.
     */
    removable: z.boolean().optional(),
    /** A person's line that asks the agent, by @ and its name. Row S7e: the agent answers only when a person asks it there. */
    asks: z.literal(true).optional(),
    /** The agent's line: the line it answers, which asked it. Its actingFor names who asked, row S7b. */
    answers: Id.optional(),
  })
  .superRefine((l, ctx) => {
    const say = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    if (!talks(l.by)) say(["by"], "a line is said by a person or the agent");
    if (l.by.kind === "agent" && l.answers === undefined) say(["answers"], "the agent says a line only to answer one that asked it");
    if (l.by.kind !== "agent" && l.answers !== undefined) say(["answers"], "only the agent's line answers an ask");
    if (l.by.kind !== "person" && l.asks) say(["asks"], "only a person asks the agent");
    if (l.words === undefined && !l.removed) say(["words"], "a line says something");
    if (l.removedBy && !l.removed) say(["removedBy"], "only a removed line names who removed it");
    if (l.words === undefined && l.was.length) say(["was"], "a removed line kept from you keeps its old words from you too");
    if (l.words !== undefined) {
      const missing = nameMissing(l.words, l.names);
      if (missing >= 0) say(["names", missing], `@${l.names[missing]?.name} is not in its words`);
    }
  });
export type Line = z.infer<typeof Line>;

/** Whether a line names this person. By their id, row S7b. */
export const namesPerson = (l: Line, who: Actor) => who.kind === "person" && l.names.some((p) => p.id === who.id);

/**
 * A thread: a talk a person starts about a set of records, with the people they picked. Row S7e, and row A15, Nate's
 * answer on Dec 5: "Yes. Start a thread takes the tray's records, and you pick the people". Only its people see it.
 * Its records are named as they were when it started.
 *
 * Row S7e, Nate's answer on thread-anchors, Dec 7: "A thread with one person is allowed when it came from a chat". So a
 * thread saved from a chat, step 1.42, may have only the person who saved it. Any other has at least two.
 */
export const Thread = z
  .strictObject({
    id: Id,
    title: Words,
    about: z.array(Ref).min(1, "a thread answers to a set of records, at least one"),
    people: z.array(Person).min(1, "a thread has the person who started it"),
    by: Person,
    at: When,
    /** It came from a chat, saved as a record. Row S7e: it goes one way, and it never goes back to a chat. */
    fromChat: z.literal(true).optional(),
  })
  .superRefine((t, ctx) => {
    if (t.people.length < 2 && !t.fromChat) ctx.addIssue({ code: "custom", path: ["people"], message: "a thread has the person who started it and at least one more, unless it was saved from a talk with the agent" });
    const ids = t.people.map((p) => p.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["people"], message: "each person is in a thread once" });
    if (!ids.includes(t.by.id)) ctx.addIssue({ code: "custom", path: ["by"], message: "the person who started a thread is one of its people" });
  });
export type Thread = z.infer<typeof Thread>;

/** Whether a person is in a thread. By their id, row S7b. */
export const inThread = (t: Thread, who: Actor) => who.kind === "person" && t.people.some((p) => p.id === who.id);

/**
 * A record's channel, or a thread, as one person sees it. Row S7e: whoever can open its record sees a channel, and only
 * its people see a thread. When its record is gone, a channel stays, read only, and says so with the name it had.
 * Lines are oldest first, and an app that has to cut sends the newest, so a new line always shows.
 */
export const Channel = z
  .strictObject({
    on: Ref,
    /** A thread's own: its title, its records, and its people. Missing on a record's channel. */
    thread: Thread.optional(),
    gone: z.boolean(),
    lines: z.array(Line),
    /** When this person last read it, kept by the app. Null when never. */
    seen: When.nullable(),
  })
  .superRefine((c, ctx) => {
    const ids = new Set(c.lines.map((l) => l.id));
    if (c.thread && c.thread.id !== c.on.id) ctx.addIssue({ code: "custom", path: ["thread"], message: "a thread's talk is on the thread" });
    c.lines.forEach((l, i) => {
      // Row S7e: the agent answers only when a person asks it there, and its line names who asked.
      if (l.by.kind === "agent" && l.answers !== undefined) {
        const asked = c.lines.find((x) => x.id === l.answers);
        if (!asked?.asks) ctx.addIssue({ code: "custom", path: ["lines", i, "answers"], message: "the agent answers a line in the same talk that asked it" });
        else if (asked.by.name !== l.by.actingFor) ctx.addIssue({ code: "custom", path: ["lines", i, "by"], message: "the agent's line names who asked it" });
      }
      if (c.thread) {
        if (!("thread" in l.to) || l.to.thread !== c.thread.id) ctx.addIssue({ code: "custom", path: ["lines", i, "to"], message: "a line in a thread answers to the thread" });
      } else {
        const on = "record" in l.to ? l.to.record : null;
        if (!on || on.app !== c.on.app || on.type !== c.on.type || on.id !== c.on.id) ctx.addIssue({ code: "custom", path: ["lines", i, "to"], message: "a line in a channel answers to its record" });
      }
      if (l.replyTo === undefined) return;
      const parent = c.lines.find((p) => p.id === l.replyTo);
      if (!ids.has(l.replyTo)) ctx.addIssue({ code: "custom", path: ["lines", i, "replyTo"], message: "a reply answers a line in the same channel" });
      else if (parent?.replyTo !== undefined) ctx.addIssue({ code: "custom", path: ["lines", i, "replyTo"], message: "replies are one level deep" });
    });
  });
export type Channel = z.infer<typeof Channel>;

/**
 * What a person has to hear about, for the marks and for Needs you. Each thing whose channel has lines, and whether
 * they have read them all, for the speech mark. And each line that names them and is not yet answered.
 */
export const Heard = z.strictObject({
  /**
   * Each record's channel with lines, and each thread this person is in. gone: its record is gone, so its channel is
   * read only. last: when its newest line was said, so the newest talk can come first.
   */
  talk: z.array(z.strictObject({ on: Ref, unread: z.boolean(), gone: z.boolean(), last: When })),
  named: z.array(Line),
  /** The threads this person is in. */
  threads: z.array(Thread),
});
export type Heard = z.infer<typeof Heard>;

const Say = z.strictObject({
  do: z.literal("say"),
  id: Id,
  to: AnswersTo,
  words: Sentence,
  names: z.array(Person),
  replyTo: Id.optional(),
  /** A person's line asks the agent. */
  asks: z.literal(true).optional(),
  /** The agent's line answers this ask. */
  answers: Id.optional(),
});
const Change = z.strictObject({ do: z.literal("change"), id: Id, words: Sentence, names: z.array(Person) });
const Remove = z.strictObject({ do: z.literal("remove"), id: Id });
/**
 * A chat saved as a record, step 1.42. Row S7e, Nate's words, Dec 7: "As record anchors it to the items in the trey or
 * whatever was talked about in the chat." And: "All of it. I see exactly what will be written before I say yes." It
 * starts a thread with every line of the chat, as it was said. The person may pick nobody, and then it is theirs alone.
 */
const ChatAsRecord = z.strictObject({
  do: z.literal("record"),
  thread: z.strictObject({ id: Id, title: Words, about: z.array(Ref).min(1, "what is saved as a record answers to at least one record"), people: z.array(Person) }),
  /** The agent the chat was with, by its name. Each of its lines names the person who asked it, row S7b. */
  agent: Words,
  lines: z.array(z.strictObject({ id: Id, who: z.enum(["you", "agent"]), words: Words, at: When })).min(1, "what is saved as a record has at least one line"),
});
/** Start a thread, with its first line. Its id and the line's are made where it is typed. */
const Start = z.strictObject({
  do: z.literal("start"),
  thread: z.strictObject({ id: Id, title: Words, about: z.array(Ref).min(1, "a thread answers to a set of records, at least one"), people: z.array(Person).min(1, "pick at least one person") }),
  id: Id,
  words: Sentence,
  names: z.array(Person),
});

/**
 * The seam's post call: say a line, change one, remove one, or start a thread with its first line. Nate's answer,
 * Dec 5: "post takes the same caller as act". The caller rides beside the line, never inside it, row A2. A new line's
 * id is made where it is typed, so a retry never says it twice.
 */
export const Post = z
  .strictObject({ caller: Caller, line: z.discriminatedUnion("do", [Say, Change, Remove, Start, ChatAsRecord], { error: "a post says, changes, or removes a line, starts a thread, or saves a talk with the agent as a record" }) })
  .superRefine((p, ctx) => {
    if (!talks(p.caller.who)) ctx.addIssue({ code: "custom", path: ["caller", "who"], message: "a line is said by a person or the agent" });
    if (p.line.do === "say") {
      if (p.caller.who.kind === "agent" && p.line.answers === undefined) ctx.addIssue({ code: "custom", path: ["line", "answers"], message: "the agent says a line only to answer one that asked it" });
      if (p.caller.who.kind !== "agent" && p.line.answers !== undefined) ctx.addIssue({ code: "custom", path: ["line", "answers"], message: "only the agent's line answers an ask" });
      if (p.caller.who.kind !== "person" && p.line.asks) ctx.addIssue({ code: "custom", path: ["line", "asks"], message: "only a person asks the agent" });
    } else if (p.caller.who.kind === "agent") {
      ctx.addIssue({ code: "custom", path: ["line", "do"], message: "the agent only answers. It starts, changes, and removes nothing" });
    }
    if (p.line.do === "remove" || p.line.do === "record") return;
    const missing = nameMissing(p.line.words, p.line.names);
    if (missing >= 0) ctx.addIssue({ code: "custom", path: ["line", "names", missing], message: `@${p.line.names[missing]?.name} is not in its words` });
  });
export type Post = z.infer<typeof Post>;

/** What post answers: the line as it is now, or why not, in words a person reads. */
export const Posted = z.discriminatedUnion("posted", [z.strictObject({ posted: z.literal(true), line: Line }), z.strictObject({ posted: z.literal(false), why: Words })]);
export type Posted = z.infer<typeof Posted>;

/**
 * Row S7e: something changed in talk this person may see. A line was said, changed, or removed, or a thread started.
 * on is the record whose channel it is, or the thread. It carries no words: the shell reads them through talk, as this
 * person sees them. Nate's answer, Dec 5, on how a new line reaches you: "Nothing pops up." It refreshes the count, the
 * speech marks, and a channel that is open.
 */
export const Landed = z.strictObject({ on: Ref, line: Id });
export type Landed = z.infer<typeof Landed>;

/** Which channel to read: a record's, as one person sees it. */
export const TalkAsk = z.strictObject({ on: Pointer, who: Actor });
export type TalkAsk = z.infer<typeof TalkAsk>;
