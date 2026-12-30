// The small pieces every contract is built from.
import { z } from "zod";

/** A non-empty id. */
export const Id = z.string().min(1, "needs an id");

/** A word an app owns, like "gap" or "proposal". Lowercase words joined by dashes. */
export const Slug = z.string().regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, "must be lowercase words joined by dashes");

/** Words a person reads. Never empty. */
export const Words = z.string().trim().min(1, "cannot be empty");

/** A moment, as an ISO date and time with its offset. */
export const When = z.iso.datetime({ offset: true });

/**
 * Who did something. One list for the trail, the evidence, and the caller. Rows S7b and A5, as amended Dec 4.
 * A model scores and never writes, so a model is never a caller. Row J10.
 */
export const ActorKind = z.enum(["person", "agent", "model", "rule", "system"]);
export type ActorKind = z.infer<typeof ActorKind>;

/**
 * A person. Row S7b, Nate's answer on Dec 5: "Yes. A person has an id, and actors are compared by it." So two people
 * with one name are never one.
 */
export const Person = z.object({ kind: z.literal("person"), id: Id, name: Words, role: Words.optional() });
export type Person = z.infer<typeof Person>;

export const Actor = z.discriminatedUnion("kind", [
  Person,
  /**
   * The agent names who it acted for. Step 2.11: and by their id, since two people can share a name. A line an app stored
   * before 0.9.0 has none, and still reads.
   */
  z.object({ kind: z.literal("agent"), name: Words, actingFor: Words, actingForId: Id.optional() }),
  /** A model names itself and its version. */
  z.object({ kind: z.literal("model"), name: Words, version: Words }),
  /** A rule names its owner. */
  z.object({ kind: z.literal("rule"), name: Words, owner: Words }),
  z.object({ kind: z.literal("system"), name: Words }),
]);
export type Actor = z.infer<typeof Actor>;

/** Whether two actors are the same one. A person by their id, row S7b. The others by their name. */
export const sameActor = (a: Actor, b: Actor): boolean => (a.kind === "person" && b.kind === "person" ? a.id === b.id : a.kind === b.kind && a.name === b.name);

/**
 * Step 2.11, row A2: who is asking, and in which project, when the app has more than one. It goes first in every call on the
 * seam, a read as well as a change. The app's server still decides who the person is. What the page says is never proof.
 */
export const Asking = z.strictObject({ who: Actor, project: Id.optional() });
export type Asking = z.infer<typeof Asking>;

const GONE = "That is gone.";
/**
 * Step 2.11: what an app throws from a read when the thing is gone, so the page says so, row S7e. Any other failure is a read
 * that did not work, and the page says that, with a way to try again. Step 2.22: its words are read by a person, so give a reason
 * in whole sentences, like "It was merged into the March order." With none given, the page says only that it is gone.
 */
export class Gone extends Error {
  override readonly name = "Gone";
  constructor(says = GONE) {
    super(says);
  }
}
/** Whether a failed read says the thing is gone. By its name, so a second copy of this package in a page is read the same way. */
export const isGone = (e: unknown): boolean => e instanceof Error && e.name === "Gone";
/** Step 2.22: the app's own reason that a thing is gone, or none when it gave none. */
export const goneSays = (e: unknown): string | undefined => (e instanceof Error && isGone(e) && e.message !== GONE ? e.message.trim() || undefined : undefined);

/** Where a thing lives: an app, a type, and an id. This is what a request names. Row A2. */
export const Pointer = z.strictObject({ app: Slug, type: Slug, id: Id });
export type Pointer = z.infer<typeof Pointer>;

/**
 * A pointer with the words a person sees, so it can show as a chip or a link. Rows A15 and S5.
 * A request names a bare Pointer instead, so the words cannot make two callers' requests differ.
 */
export const Ref = z.strictObject({
  ...Pointer.shape,
  label: Words,
  /**
   * Step 1.58, Lines' door 20: on a place's pointer, what to open in the place, by a word the app's own surface reads,
   * as People in Lines' Rules. See placeRef. A record's pointer has none.
   */
  open: Slug.optional(),
});
export type Ref = z.infer<typeof Ref>;

/**
 * Step 1.58, Lines' door 20: one of the app's own places, named as a pointer, so a card, a figure, or a row can open it,
 * as a rail item does, in place of a float. The shell owns the app "wx", so no app's record is taken for a place. Its id
 * is the place's id, as the app gives it to AppMount. Open names what to open in it, for the place's surface to read.
 */
export const placeRef = (id: string, label: string, open?: string): Ref => (open ? { app: "wx", type: "place", id, label, open } : { app: "wx", type: "place", id, label });
/** Whether a pointer names one of the app's places, not a record. */
export const isPlace = (p: { app: string; type: string }) => p.app === "wx" && p.type === "place";

/**
 * Step 2.14: one of the app's own pages of Settings, named as a pointer, so a card, a figure or a row can open it. Its id is the page's
 * id, as the app gives it to AppMount.
 */
export const pageRef = (id: string, label: string): Ref => ({ app: "wx", type: "settings", id, label });
/** Whether a pointer names a page of Settings, not a record. */
export const isPage = (p: { app: string; type: string }) => p.app === "wx" && p.type === "settings";

/** A record named in a sentence: the words as the sentence says them, and the record they name. Row S21. */
export const Mention = z.strictObject({ words: Words, to: Ref });
export type Mention = z.infer<typeof Mention>;

/** Where each mention's words start in the text, each found after the one before. -1 for one that is not there. */
const startsOf = (text: string, mentions: readonly Mention[]): number[] => {
  let from = 0;
  return mentions.map((m) => {
    const at = text.indexOf(m.words, from);
    if (at >= 0) from = at + m.words.length;
    return at;
  });
};

/**
 * Words a person reads, which may name records. Row S21, Dec 4: "A sentence that names a record carries the link: a
 * mention." Plain words name none. With mentions, each one names a record, and its words are in the text, after the
 * one before, so a sentence draws the same way every time.
 */
export const Sentence = z.union(
  [
    Words,
    z.strictObject({ text: Words, mentions: z.array(Mention).min(1, "a sentence with mentions names at least one") }).superRefine((s, ctx) => {
      startsOf(s.text, s.mentions).forEach((at, i) => {
        if (at < 0) ctx.addIssue({ code: "custom", path: ["mentions", i, "words"], message: `"${s.mentions[i]?.words}" is not in the sentence, after the mention before it` });
      });
    }),
  ],
  { error: "a sentence is words, or words with mentions that each name a record" },
);
export type Sentence = z.infer<typeof Sentence>;

/** The words alone, for where a mention cannot go, like a button's own words or a label read aloud. */
export const textOf = (s: Sentence): string => (typeof s === "string" ? s : s.text);

/** One piece of a sentence: plain words, or the words of a mention and the record they name. */
export type Piece = { text: string; to?: Ref };

/** A sentence in order, in pieces, for drawing. A mention whose words are not there is drawn as plain words. */
export function piecesOf(s: Sentence): Piece[] {
  if (typeof s === "string") return [{ text: s }];
  const out: Piece[] = [];
  let from = 0;
  startsOf(s.text, s.mentions).forEach((at, i) => {
    const m = s.mentions[i];
    if (!m || at < 0) return;
    if (at > from) out.push({ text: s.text.slice(from, at) });
    out.push({ text: m.words, to: m.to });
    from = at + m.words.length;
  });
  if (from < s.text.length) out.push({ text: s.text.slice(from) });
  return out;
}

/**
 * A sentence that names records by their own words: each record's label, where the text says it. The engine writes
 * a sentence this way, so a record's name and its mention cannot differ. A label the text does not say is a mistake in
 * the engine, so it throws, and the engine's tests find it.
 */
export function said(text: string, ...records: readonly Ref[]): Sentence {
  if (!records.length) return text;
  const mentions = records.map((to) => ({ words: to.label, to }));
  const missing = startsOf(text, mentions).findIndex((at) => at < 0);
  if (missing >= 0) throw new Error(`"${records[missing]?.label}" is not in "${text}", after the record before it`);
  return { text, mentions };
}

/** Words before and after a sentence. Its mentions stay, since each is found by its words. Like "Done by you. " first. */
export const around = (before: string, s: Sentence, after = ""): Sentence =>
  typeof s === "string" ? `${before}${s}${after}` : { text: `${before}${s.text}${after}`, mentions: s.mentions };

/** A day, as 2026-12-26. Step 2.20. */
export const Day = z.iso.date();
export type Day = z.infer<typeof Day>;

/** How many there are. An app that can't count them all says at least how many, and never a guess. Step 2.20. */
export const Count = z.union([z.int().min(0), z.strictObject({ atLeast: z.int().min(1) })]);
export type Count = z.infer<typeof Count>;

/**
 * Where a row that leads out goes: a page on another site, https only. Any other kind of address is refused. Step 2.20, planning's
 * change C4 to the shapes of 0.10.0.
 */
export const OutsideAddress = z.url({ protocol: /^https$/, error: "a row leads out to a web page, https only" });
export const isOutsideAddress = (s: string): boolean => OutsideAddress.safeParse(s).success;
/** Any site at all. An address that is still on it, once a browser's rules have read it, is on the app's own. */
const HERE = "https://app.invalid";
const staysHere = (s: string): boolean => {
  try {
    return new URL(s, HERE).origin === HERE;
  } catch {
    return false;
  }
};
/**
 * Step 2.44, row S5, Nate's pick of Dec 28, "Yes, in the same tab": one of the app's own pages from before WX, by its address in the
 * app, like /boats/12. It begins with one slash and holds no backslash. Those words alone are not enough: a browser drops a tab or a
 * line break, so a slash, a tab and a slash is a way out of the app. So it is read as a browser reads it, and must still be on the
 * app's own site.
 */
export const OwnPage = z.string().refine((s) => /^\/(?!\/)/.test(s) && !s.includes("\\") && staysHere(s), { error: "a row opens one of the app's own pages by its address in the app, like /boats/12" });
export const isOwnPage = (s: string): boolean => OwnPage.safeParse(s).success;
/**
 * What a row opens: a record, which opens as a float, a page outside, like a commit on GitHub, or one of the app's own pages from
 * before WX. It is never nothing, row S5.
 */
export const Opens = z.union([Ref, z.strictObject({ address: OutsideAddress }), z.strictObject({ page: OwnPage })]);
export type Opens = z.infer<typeof Opens>;
/** Whether a row opens a record. Only such a row can be ticked, since an act needs a record. */
export const opensRecord = (o: Opens): o is Ref => "id" in o;

/**
 * One labeled value, and what it opens. Row S5, as amended Dec 4: every row opens a float.
 * What it opens is required, so a number never ships without it. Step 2.20: it may be a page outside, and two rows of one name may
 * have an `id` each, and a second `line` to tell them apart. Step 2.49, row L1, Nate's pick
 * of Dec 29, Basic or Detail: an app may say one thing two ways. The field that was always there says it short and plain, and `detail` beside
 * it says all of it. A person picks which, once for the whole app. Where an app gives one, that one is shown, and there is nothing to pick.
 */
export const Row = z.object({ id: Id.optional(), label: Words, value: z.string(), detail: Words.optional(), line: Words.optional(), opens: Opens });
export type Row = z.infer<typeof Row>;

/**
 * Where a piece of evidence leads. Row A5, as amended Dec 4.
 * One of our own records is a pointer, and opens as a float. An outside address is the fallback, web pages only.
 */
/** An outside address: a web page, http or https, and nothing a browser would run. Row A5. */
export const Address = z.url({ protocol: /^https?$/, error: "an outside address is a web page, http or https" });
/** Step 1.60, Lines' door 22: whether words are an outside address the shell may draw as a link. Checked again as drawn. */
export const isAddress = (s: string) => Address.safeParse(s).success;

export const Link = z.union([z.strictObject({ record: Ref }), z.strictObject({ address: Address })]);
export type Link = z.infer<typeof Link>;

/**
 * Where a fact came from, and how fresh it is. Row A5.
 * The engine decides, per source, when old is too old, and says so in `stale`.
 */
export const Evidence = z.object({
  source: Words,
  asOf: When,
  by: ActorKind,
  stale: z.boolean(),
  link: Link.optional(),
});
export type Evidence = z.infer<typeof Evidence>;
