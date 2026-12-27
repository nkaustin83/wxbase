// What a person keeps, so it goes where the person goes. Step 2.12, rows S7a, S8, S25 and S28. Nate's picks, Dec 23: "Find
// the app as you left it, anywhere" and "What I kept, and the tray". The page holds each thing on the device, as before, and
// sends it here as small entries. The app keeps the entries on its server, by the one rule in this file.
//
// Nothing here needs a page or a browser, so an app's server runs the same rule the page does. The SQL is in the note of 0.9.0.
import { z } from "zod";
import { type Actor, Id, Ref, When } from "./base";
import { Annotation } from "./note";

/** What can follow a person. A setting, the last project, and from 0.10.0 the places they were last on, belong to the person. The rest belong to a project, if there are any. */
export const KeptKind = z.enum(["mark", "first", "pin", "note", "comment", "tray", "setting", "project", "visit"]);
export type KeptKind = z.infer<typeof KeptKind>;
/** The kinds that are kept for the person in every project, so their entries name none. */
export const ofPerson = (kind: KeptKind): boolean => kind === "setting" || kind === "project" || kind === "visit";

/**
 * When an entry was made, as text that sorts: the time, a counter, and the device. Empty is a thing kept before 0.9.0, which
 * is older than any other. A note taken away starts with ~, which sorts after every time, so it is final.
 * A database must compare it by its bytes: in Postgres, `collate "C"`.
 */
const AT = /^(?:|~?\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z-[0-9a-z]{4}-[0-9a-z]{6})$/;
export const KeptAt = z.string().regex(AT, "is a time the base wrote, or empty");
const FINAL = "~";
const STAMP = 24;

/** The text for a moment. `count` tells apart what one device made in the same millisecond. */
export const keptAt = (ms: number, count: number, device: string, final = false): string => `${final ? FINAL : ""}${new Date(ms).toISOString()}-${count.toString(36).padStart(4, "0")}-${device}`;
const bare = (at: string) => (at.startsWith(FINAL) ? at.slice(1) : at);
/** The moment in it, in milliseconds. Before every other, for a thing kept before 0.9.0. */
export const keptTime = (at: string): number => (at ? Date.parse(bare(at).slice(0, STAMP)) : Number.NEGATIVE_INFINITY);
/** The counter in it. */
export const keptCount = (at: string): number => (at ? Number.parseInt(bare(at).slice(STAMP + 1, STAMP + 5), 36) : 0);

/** One small thing a person keeps: one card's mark, one pin, one comment, one setting. A value of null is a thing taken away. */
export const KeptEntry = z
  .strictObject({
    /** The project it belongs to. None in an app with no projects, and for what belongs to the person. */
    project: Id.optional(),
    kind: KeptKind,
    key: z.string().min(1).max(600),
    /** The base's own. An app keeps it as it is, and never reads it. */
    value: z.unknown(),
    at: KeptAt,
  })
  .refine((e) => !(ofPerson(e.kind) && e.project !== undefined), "a setting, the last project and a visit name no project");
export type KeptEntry = z.infer<typeof KeptEntry>;

/** What the app's server answers with, each time: all it now holds for this person in this project, and its own clock. */
export const KeptAnswer = z.strictObject({ entries: z.array(KeptEntry), now: When, forgotAt: When.optional() });
export type KeptAnswer = z.infer<typeof KeptAnswer>;

/** The one name of an entry: two with the same name are the same thing. */
export const keptName = (e: Pick<KeptEntry, "project" | "kind" | "key">): string => JSON.stringify([e.project ?? "", e.kind, e.key]);

/** How long a thing taken away is remembered, so an older copy cannot bring it back. */
export const KEPT_GONE_DAYS = 90;
/** How far ahead of the server's clock an entry may be. Past it, the entry gets the server's own time. */
export const KEPT_AHEAD_MS = 60_000;

/** The one rule: the later entry stays. On a tie, the one the server holds. */
export const keptLater = (sent: Pick<KeptEntry, "at">, held: Pick<KeptEntry, "at"> | undefined): boolean => !held || sent.at > held.at;

/**
 * What a server does with what a page sent, before it compares: what is older than the person's forgetting is refused, and a
 * clock that runs far ahead gets the server's own time, so it cannot win for a day. Of two with one name the later stays, and on
 * a tie the first: an old list may hold a pin twice, and Postgres refuses a write that meets one row twice.
 */
export function keptToSave(sent: readonly KeptEntry[], server: { now: string; forgotAt?: string | undefined }): KeptEntry[] {
  const now = Date.parse(server.now);
  const forgot = server.forgotAt ? Date.parse(server.forgotAt) : null;
  const kept = new Map<string, KeptEntry>();
  for (const e of sent) {
    const t = keptTime(e.at);
    if (forgot !== null && t <= forgot) continue;
    const entry = t <= now + KEPT_AHEAD_MS ? e : { ...e, at: `${e.at.startsWith(FINAL) ? FINAL : ""}${new Date(now).toISOString()}${bare(e.at).slice(STAMP)}` };
    const name = keptName(entry);
    if (keptLater(entry, kept.get(name))) kept.set(name, entry);
  }
  return [...kept.values()];
}

/** Whose things these are: the person asking, or the one an agent asks for. */
export const keptFor = (who: Actor): string | null => (who.kind === "person" ? who.id : who.kind === "agent" ? (who.actingForId ?? null) : null);

type Row = { entry: KeptEntry; saved: number };
/**
 * A server in memory that keeps the rule, for a test and for the lab. It is also the shape of a real one, in few lines. `clock`
 * is its own, never the page's. `saved` is what it held before, from its own `saved()`.
 */
export function keptMemory(clock: () => number = Date.now, saved?: string) {
  type Held = { rows: Map<string, Row>; forgotAt?: string };
  const people = new Map<string, Held>((saved ? (JSON.parse(saved) as [string, { rows: [string, Row][]; forgotAt?: string }][]) : []).map(([id, h]) => [id, { ...h, rows: new Map(h.rows) }]));
  const of = (who: Actor) => {
    const id = keptFor(who);
    if (!id) throw new Error("No one is asking.");
    const held: Held = people.get(id) ?? { rows: new Map<string, Row>() };
    people.set(id, held);
    return held;
  };
  type Who = { who: Actor; project?: string | undefined };
  const read = ({ who, project }: Who): KeptAnswer => {
    const held = of(who);
    const now = clock();
    for (const [name, r] of held.rows) if (r.entry.value === null && now - r.saved > KEPT_GONE_DAYS * 86_400_000) held.rows.delete(name);
    const entries = [...held.rows.values()].map((r) => r.entry).filter((e) => e.project === undefined || e.project === project);
    return { entries, now: new Date(now).toISOString(), ...(held.forgotAt ? { forgotAt: held.forgotAt } : {}) };
  };
  return {
    read,
    write(asking: Who, sent: readonly KeptEntry[]): KeptAnswer {
      const held = of(asking.who);
      const now = clock();
      if (sent.some((e) => e.project !== undefined && e.project !== asking.project)) throw new Error("An entry names another project.");
      for (const entry of keptToSave(sent, { now: new Date(now).toISOString(), forgotAt: held.forgotAt })) {
        const name = keptName(entry);
        if (keptLater(entry, held.rows.get(name)?.entry)) held.rows.set(name, { entry, saved: now });
      }
      return read(asking);
    },
    forget(asking: Who): KeptAnswer {
      const held = of(asking.who);
      held.rows.clear();
      held.forgotAt = new Date(clock()).toISOString();
      return read(asking);
    },
    /** All it holds, as text. */
    saved: () => JSON.stringify([...people].map(([id, h]) => [id, { ...h, rows: [...h.rows] }])),
  };
}

// Lists as they were kept before 0.9.0, made into entries.

/** The name of a thing pinned, or put in the tray: what it points to. */
export const keptRef = (r: Pick<Ref, "app" | "type" | "id">): string => `${r.app}/${r.type}/${r.id}`;
/** Where an old list had a thing. It sorts before every time, so what was there first stays first. */
export const oldPlace = (i: number): string => `0${String(i).padStart(4, "0")}`;
/** One comment's name. A note's comments have no id of their own, so it is the note, the moment, and which one of that moment. */
export const commentKeys = (note: string, comments: readonly { at: string }[]): string[] => {
  const seen = new Map<string, number>();
  return comments.map((c) => {
    const n = seen.get(c.at) ?? 0;
    seen.set(c.at, n + 1);
    return `${note}/${c.at}${n ? `/${n}` : ""}`;
  });
};

/**
 * Pins or notes an app kept on its own server before 0.9.0, as whole lists, made into entries. They have no time, so anything
 * newer wins, and a list from a server and the same list in a browser meet as one. An app runs it once. One that cannot be read
 * is left out, as the page always did.
 */
export function entriesOf(kind: "pin" | "note", list: unknown, project?: string): KeptEntry[] {
  if (!Array.isArray(list)) return [];
  const at = project ? { project } : {};
  if (kind === "pin")
    return list.flatMap((v: unknown, i) => {
      const ref = Ref.safeParse(v);
      return ref.success ? [{ ...at, kind: "pin" as const, key: keptRef(ref.data), value: { ref: ref.data, place: oldPlace(i) }, at: "" }] : [];
    });
  return list.flatMap((v: unknown) => {
    const note = Annotation.safeParse(v);
    if (!note.success) return [];
    const { comments, ...own } = note.data;
    const keys = commentKeys(own.id, comments);
    return [{ ...at, kind: "note" as const, key: own.id, value: own, at: "" }, ...comments.map((c, i) => ({ ...at, kind: "comment" as const, key: keys[i] ?? "", value: c, at: "" }))];
  });
}
