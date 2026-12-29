// Each list a person keeps, and how it is made into entries and back. Step 2.12, rows S7a, S8, S28 and L1. The lists are on
// the device as they were before 0.9.0, under the same keys, so nothing kept is moved and an older page still reads them.
import { Annotation, commentKeys, type KeptKind, keptRef, NoteComment, Ref, Sentence } from "@wxbase/contracts";
import type { Asked, BriefMarks } from "./brief";
import { type Bit, type KeptPart } from "./kept-book";
import type { Settings } from "./settings";

const field = (v: unknown, name: string): unknown => (v && typeof v === "object" ? (v as Record<string, unknown>)[name] : undefined);

/** Pins, and the tray's chips: each is what it points to, and holds its place, which is when it was put there. */
export const refsPart = (kind: "pin" | "tray") => ({
  kinds: [kind] as readonly KeptKind[],
  reads: (b: Bit) => Ref.safeParse(field(b.value, "ref")).success,
  split: (list: readonly Ref[], held: (kind: KeptKind, key: string) => unknown, place: (i: number) => string): Bit[] =>
    list.map((ref, i) => {
      const key = keptRef(ref);
      const at = field(held(kind, key), "place");
      return { kind, key, value: { ref, place: typeof at === "string" ? at : place(i) } };
    }),
  join: (bits: readonly Bit[]): Ref[] =>
    bits
      .flatMap((b) => {
        const ref = Ref.safeParse(field(b.value, "ref"));
        return ref.success ? [{ ref: ref.data, by: `${String(field(b.value, "place") ?? "")} ${b.key}` }] : [];
      })
      .sort((a, b) => (a.by < b.by ? -1 : 1))
      .map((x) => x.ref),
});

/** Notes. Each comment is an entry of its own, so two devices that comment on one note keep both. */
export const notesPart = {
  kinds: ["note", "comment"] as readonly KeptKind[],
  reads: (b: Bit) => (b.kind === "note" ? Annotation.safeParse({ ...(b.value as object), comments: [] }).success : NoteComment.safeParse(b.value).success),
  split: (list: readonly Annotation[]): Bit[] =>
    list.flatMap((n) => {
      const { comments, ...own } = n;
      const keys = commentKeys(n.id, comments);
      return [{ kind: "note" as const, key: n.id, value: own }, ...comments.map((c, i) => ({ kind: "comment" as const, key: keys[i] ?? "", value: c }))];
    }),
  join: (bits: readonly Bit[]): Annotation[] => {
    const comments = bits.flatMap((b) => {
      const c = b.kind === "comment" ? NoteComment.safeParse(b.value) : null;
      return c?.success ? [{ key: b.key, c: c.data }] : [];
    });
    return bits
      .flatMap((b) => {
        if (b.kind !== "note") return [];
        const own = comments.filter((c) => c.key.startsWith(`${b.key}/`)).sort((x, y) => (x.c.at === y.c.at ? (x.key < y.key ? -1 : 1) : x.c.at < y.c.at ? -1 : 1));
        const n = Annotation.safeParse({ ...(b.value as object), comments: own.map((c) => c.c) });
        return n.success ? [n.data] : [];
      })
      .sort((x, y) => (x.at === y.at ? (x.id < y.id ? -1 : 1) : x.at < y.at ? -1 : 1));
  },
};

type CardMark = { done?: Sentence; asked?: Asked; later?: true; unfiled?: true; changed?: true };
const markOf = (v: unknown): CardMark | null => {
  if (!v || typeof v !== "object") return null;
  const done = Sentence.safeParse(field(v, "done"));
  const asked = field(v, "asked");
  const ask = field(asked, "ask");
  const at = field(asked, "at");
  const m: CardMark = {
    ...(done.success ? { done: done.data } : {}),
    ...(done.success && typeof ask === "string" && typeof at === "string" ? { asked: { ask, at } } : {}),
    ...(field(v, "later") === true ? { later: true as const } : {}),
    ...(field(v, "unfiled") === true ? { unfiled: true as const } : {}),
    ...(field(v, "changed") === true ? { changed: true as const } : {}),
  };
  return Object.keys(m).length ? m : null;
};
const FIRST = "card";

/** The Brief's marks. All that one card holds is one entry, so Done on one device and Later on another are the same thing twice. */
export const marksPart = {
  kinds: ["mark", "first"] as readonly KeptKind[],
  reads: (b: Bit) => (b.kind === "first" ? typeof b.value === "string" : markOf(b.value) !== null),
  split: (m: BriefMarks): Bit[] => {
    const ids = new Set([m.done, m.asked, m.later, m.unfiled, m.changed].flatMap((x) => Object.keys(x)));
    const cards = [...ids].flatMap((id): Bit[] => {
      const v = markOf({ done: m.done[id], asked: m.asked[id], later: m.later[id], unfiled: m.unfiled[id], changed: m.changed[id] });
      return v ? [{ kind: "mark", key: id, value: v }] : [];
    });
    return m.first ? [...cards, { kind: "first", key: FIRST, value: m.first }] : cards;
  },
  join: (bits: readonly Bit[]): BriefMarks => {
    const cards = bits.flatMap((b) => {
      const v = b.kind === "mark" ? markOf(b.value) : null;
      return v ? [[b.key, v] as const] : [];
    });
    const pick = <T>(of: (v: CardMark) => T | undefined): Record<string, T> => Object.fromEntries(cards.flatMap(([id, v]) => { const x = of(v); return x === undefined ? [] : [[id, x]]; }));
    const first = bits.find((b) => b.kind === "first")?.value;
    return { done: pick((v) => v.done), later: pick((v) => v.later), unfiled: pick((v) => v.unfiled), first: typeof first === "string" ? first : null, asked: pick((v) => v.asked), changed: pick((v) => v.changed) };
  },
};

/** Settings, one entry each. One that is the app's own start is not kept, so taking it away is going back to that. */
/** `modeHere`, step 2.45: light or dark is this computer's own, so it is never sent. One the server holds from before is left as it is. */
export const settingsPart = (fallback: Settings, parse: (raw: unknown) => Settings, modeHere = false) => {
  const staysHere = (k: string) => modeHere && k === "mode";
  return {
    kinds: ["setting"] as readonly KeptKind[],
    // A look this version of the app does not have reads as the start. It stays in the book, for the device that has it.
    reads: (b: Bit) => !staysHere(b.key) && field(parse({ ...fallback, [b.key]: b.value }), b.key) === b.value,
    split: (s: Settings): Bit[] => (Object.keys(fallback) as (keyof Settings)[]).filter((k) => s[k] !== fallback[k] && !staysHere(k)).map((k) => ({ kind: "setting" as const, key: k, value: s[k] })),
    join: (bits: readonly Bit[]): Settings => parse({ ...fallback, ...Object.fromEntries(bits.map((b) => [b.key, b.value])) }),
  };
};

/** The project the person used last, on any device. */
export const lastProjectPart = {
  kinds: ["project"] as readonly KeptKind[],
  reads: (b: Bit) => typeof b.value === "string",
  split: (id: string | null): Bit[] => (id ? [{ kind: "project" as const, key: "last", value: id }] : []),
  join: (bits: readonly Bit[]): string | null => { const v = bits[0]?.value; return typeof v === "string" ? v : null; },
};
export type AnyPart = KeptPart<never>;
