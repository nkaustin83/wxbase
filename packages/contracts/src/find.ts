// Find anything, row S27. Nate's picks on the step 1.16 report, Dec 5: "Build it as proposed" and "Required. An app
// with nothing to search answers an empty list". Here: what the shell asks an app, what the app answers, and the
// matcher. The matcher is the rules each half follows, as code: the shell runs it over what a person kept, and an app
// may run it over what it holds in memory, as the demo engine does. Case and accents fold. Every word must hit, in any
// order. The name ranks first. Typos are a fallback in every kind but numbers.
import { z } from "zod";
import { Count, Day, Id, Ref, Slug, When, Words } from "./base";

/**
 * What the search call takes, after who is asking. The words are text: no wildcard and no pattern in them means anything. Step
 * 2.11: who is asking goes first in the call, as in every other, so it is not in here.
 */
export const Search = z.strictObject({
  words: z.string().trim().min(1, "needs words").max(200, "200 letters at most"),
  /** Only these kinds, when the person narrowed it. */
  kinds: z.array(Slug).optional(),
  /** Step 2.20: only what is of these days, each day in it. The page asks this only of an app that said `dated`. */
  from: Day.optional(),
  to: Day.optional(),
  /** How many of each kind to send. */
  per: z.number().int().min(1).max(500),
  /** Where Show all picks up, for one kind. */
  after: z.strictObject({ kind: Slug, cursor: z.string().min(1) }).optional(),
});
export type Search = z.infer<typeof Search>;

/** A stretch of words that matched, as a start and an end. */
const Span = z.tuple([z.number().int().min(0), z.number().int().min(1)]).refine(([a, b]) => a < b, "a stretch starts before it ends");
/** Where the words matched: in the thing's own words, or in its line. */
export const Matched = z.strictObject({ in: z.enum(["label", "line"]), at: z.array(Span).min(1) });
export type Matched = z.infer<typeof Matched>;

/** One thing found. It is a pointer, so it opens through resolve, like every pointer in WX. */
export const Hit = z
  .strictObject({
    ref: Ref,
    kind: Slug,
    /** One more line a person reads, like the field that matched. */
    line: Words.optional(),
    matched: z.array(Matched),
    when: When.optional(),
    /**
     * A line someone said, found by its words, row S27 from step 1.18. Nate's answer, Dec 5: "Yes. Find finds a line by
     * its words, under its channel's record". The ref is its channel's record, or its thread. This is the line's id, so
     * it opens its channel at that line. Its words are the hit's line.
     */
    said: Id.optional(),
  })
  .superRefine((h, ctx) => {
    for (const m of h.matched) {
      const text = m.in === "label" ? h.ref.label : h.line;
      if (text === undefined) ctx.addIssue({ code: "custom", message: "a match in the line needs a line" });
      else if (m.at.some(([, end]) => end > text.length)) ctx.addIssue({ code: "custom", message: "a match runs past the words it marks" });
    }
    if (h.said !== undefined) {
      // Found by its words, never by its record's name: every line in a channel would match that.
      if (h.line === undefined) ctx.addIssue({ code: "custom", path: ["line"], message: "a line found needs its words" });
      if (h.matched.some((m) => m.in === "label")) ctx.addIssue({ code: "custom", path: ["matched"], message: "a line is found by its words, not by its record's name" });
      if (!h.matched.some((m) => m.in === "line")) ctx.addIssue({ code: "custom", path: ["matched"], message: "a line found marks the words that found it" });
    }
  });
export type Hit = z.infer<typeof Hit>;

/** One kind the app found, with the words a person sees and an honest count. */
export const KindFound = z.strictObject({
  kind: Slug,
  words: Words,
  /** Step 2.20: `atLeast` for an app that stops counting. "many" says that there are more, and not how many. */
  count: z.union([Count, z.literal("many")]),
  /** On a Show all page, how many of this kind the pages before it sent. */
  before: z.number().int().min(1).optional(),
  /** Where Show all picks up. Needed whenever the count is more than the hits sent so far. */
  cursor: z.string().min(1).optional(),
});
export type KindFound = z.infer<typeof KindFound>;

/**
 * What the app answers. Every hit's kind is listed, and no kind hides a match: more than it sends means a way to the rest. Step 2.20:
 * `dated` says that the app can keep to the days asked for, and did. Without it the page offers no days, since a filter that does
 * nothing is a dead end, row S5.
 */
export const Found = z.strictObject({ kinds: z.array(KindFound), hits: z.array(Hit), dated: z.literal(true).optional() }).superRefine((f, ctx) => {
  const listed = new Set(f.kinds.map((k) => k.kind));
  if (listed.size !== f.kinds.length) ctx.addIssue({ code: "custom", message: "a kind is listed twice" });
  for (const h of f.hits) if (!listed.has(h.kind)) ctx.addIssue({ code: "custom", message: `a hit's kind, ${h.kind}, is not listed` });
  for (const k of f.kinds) {
    const sent = (k.before ?? 0) + f.hits.filter((h) => h.kind === k.kind).length;
    if (typeof k.count === "number" && k.count < sent) ctx.addIssue({ code: "custom", message: `${k.words} counts ${k.count} and has sent ${sent}` });
    if ((typeof k.count !== "number" || k.count > sent) && !k.cursor) ctx.addIssue({ code: "custom", message: `${k.words} found more than it sent, with no way to the rest` });
  }
});
export type Found = z.infer<typeof Found>;

// The matcher.

/** Something the matcher can find: its own words, a line a person reads, and words it is found by but never shows. */
export type Findable = { label: string; line?: string; also?: readonly string[] };

type Folded = { text: string; from: number[]; starts: Set<number> };
const LETTER = /[\p{L}\p{N}]/u;
const MARK = /\p{M}/gu;

/** Case and accents folded, keeping where each letter came from, so a match marks the words as written. */
function fold(s: string): Folded {
  let text = "";
  const from: number[] = [];
  for (let i = 0; i < s.length; ) {
    const ch = String.fromCodePoint(s.codePointAt(i) ?? 0);
    for (const f of ch.normalize("NFD").replace(MARK, "").toLowerCase()) {
      text += f;
      from.push(i);
    }
    i += ch.length;
  }
  const starts = new Set<number>();
  for (let i = 0; i < text.length; i++) if (LETTER.test(text.charAt(i)) && (i === 0 || !LETTER.test(text.charAt(i - 1)))) starts.add(i);
  return { text, from, starts };
}

/** Folded words of what a person typed. */
export const wordsOf = (typed: string): string[] => fold(typed).text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Spaces and hyphens taken out, so "pushup" finds "Push-up", as Holli does. Each letter keeps where it came from. */
function compact(f: Folded): Folded {
  let text = "";
  const from: number[] = [];
  const starts = new Set<number>();
  for (let i = 0; i < f.text.length; i++) {
    if (/[\s-]/.test(f.text.charAt(i))) continue;
    if (f.starts.has(i)) starts.add(text.length);
    text += f.text.charAt(i);
    from.push(f.from[i] ?? 0);
  }
  return { text, from, starts };
}

/** firsts: the first letter of every word it holds, so the typo tier skips a thing that has no word to be near. */
export type Prepared<T extends Findable> = { thing: T; label: Folded; bare: Folded; line: Folded | null; also: Folded[]; firsts: Set<string> };

const firstsOf = (fs: readonly Folded[]) => new Set(fs.flatMap((f) => [...f.starts].map((i) => f.text.charAt(i))));

/** Folds each thing once, so each key typed only matches. */
export const prepare = <T extends Findable>(things: readonly T[]): Prepared<T>[] =>
  things.map((thing) => {
    const label = fold(thing.label);
    const line = thing.line ? fold(thing.line) : null;
    const also = (thing.also ?? []).map(fold);
    return { thing, label, bare: compact(label), line, also, firsts: firstsOf([label, ...(line ? [line] : []), ...also]) };
  });

/** The stretch of the original words that folded letters a to b came from. */
function span(source: string, f: Folded, a: number, b: number): [number, number] {
  const start = f.from[a] ?? 0;
  const last = f.from[b - 1] ?? start;
  return [start, last + String.fromCodePoint(source.codePointAt(last) ?? 0).length];
}

/** Where q first starts a word in f, or -1. */
function atStart(f: Folded, q: string): number {
  for (let at = f.text.indexOf(q); at !== -1; at = f.text.indexOf(q, at + 1)) if (f.starts.has(at)) return at;
  return -1;
}

/** One edit from 4 letters, two from 8. None for a number: a number one off is another number. */
const allowed = (q: string) => (/^\p{N}+$/u.test(q) ? 0 : q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0);

// Step 1.51, S27, Dec 9: three rows the distance reuses, grown when a word is longer, so a search makes no new arrays for
// each word it tries. Measured before: "ordr" ran the typo tier over all 10,000 things, and the distance, run three times
// for each word start and making two arrays a row, was most of its time.
let rows: [Int32Array, Int32Array, Int32Array] = [new Int32Array(16), new Int32Array(16), new Int32Array(16)];

/**
 * How q matches the letters of text from s, by bounded edit distance, with a swap of two letters as one edit. One pass
 * gives the distance to every length at once, so the lengths q, one less, and one more cost one pass, not three. It
 * answers the first of those lengths, in that order, within k edits, or -1.
 */
function nearAt(text: string, s: number, q: string, k: number): number {
  const width = Math.min(q.length + 1, text.length - s);
  if (width < 1) return -1;
  if (rows[0].length < width + 1) rows = [new Int32Array(width + 1), new Int32Array(width + 1), new Int32Array(width + 1)];
  let [back, prev, row] = rows;
  for (let j = 0; j <= width; j++) prev[j] = j;
  for (let i = 1; i <= q.length; i++) {
    const a = q.charCodeAt(i - 1);
    row[0] = i;
    let least = i;
    for (let j = 1; j <= width; j++) {
      const b = text.charCodeAt(s + j - 1);
      let v = Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + (a === b ? 0 : 1));
      if (i > 1 && j > 1 && a === text.charCodeAt(s + j - 2) && q.charCodeAt(i - 2) === b) v = Math.min(v, (back[j - 2] ?? 0) + 1);
      row[j] = v;
      if (v < least) least = v;
    }
    if (least > k) return -1;
    [back, prev, row] = [prev, row, back];
  }
  for (const len of [q.length, q.length - 1, q.length + 1]) if (len >= 2 && len <= width && (prev[len] ?? k + 1) <= k) return len;
  return -1;
}

/** Where q is one or two edits from the start of a word in f, keeping the first letter. Null when nowhere. */
function nearStart(f: Folded, q: string): [number, number] | null {
  const k = allowed(q);
  if (!k) return null;
  const first = q.charAt(0);
  for (const s of f.starts) {
    if (f.text.charAt(s) !== first) continue;
    const len = nearAt(f.text, s, q, k);
    if (len > 0) return [s, s + len];
  }
  return null;
}

export type Match = { score: number; typo: boolean; matched: Matched[] };

/** How one thing matches the typed words, or null. Every word must hit somewhere, in any order. */
function matchOne<T extends Findable>(p: Prepared<T>, words: readonly string[], whole: string, typos: boolean): Match | null {
  const label: [number, number][] = [];
  const line: [number, number][] = [];
  let score = 0;
  let typo = false;
  for (const q of words) {
    let at = atStart(p.label, q);
    if (at >= 0) {
      score += 4;
      label.push(span(p.thing.label, p.label, at, at + q.length));
      continue;
    }
    at = p.label.text.indexOf(q);
    if (at >= 0) {
      score += 3;
      label.push(span(p.thing.label, p.label, at, at + q.length));
      continue;
    }
    at = atStart(p.bare, q);
    if (at >= 0) {
      score += 3;
      label.push(span(p.thing.label, p.bare, at, at + q.length));
      continue;
    }
    if (p.line && p.thing.line !== undefined) {
      at = atStart(p.line, q);
      if (at < 0) at = p.line.text.indexOf(q);
      if (at >= 0) {
        score += p.line.starts.has(at) ? 2 : 1;
        line.push(span(p.thing.line, p.line, at, at + q.length));
        continue;
      }
    }
    const also = p.also.findIndex((f) => f.text.includes(q));
    if (also >= 0) {
      score += atStart(p.also[also] as Folded, q) >= 0 ? 2 : 1;
      continue;
    }
    if (typos && p.firsts.has(q.charAt(0))) {
      const near = nearStart(p.label, q);
      if (near) {
        score += 0.5;
        typo = true;
        label.push(span(p.thing.label, p.label, near[0], near[1]));
        continue;
      }
      const nearLine = p.line && p.thing.line !== undefined ? nearStart(p.line, q) : null;
      if (nearLine && p.line && p.thing.line !== undefined) {
        score += 0.5;
        typo = true;
        line.push(span(p.thing.line, p.line, nearLine[0], nearLine[1]));
        continue;
      }
      if (p.also.some((f) => nearStart(f, q))) {
        score += 0.5;
        typo = true;
        continue;
      }
    }
    return null;
  }
  if (p.label.text === whole) score += 10;
  else if (p.label.text.startsWith(whole)) score += 5;
  const matched: Matched[] = [];
  if (label.length) matched.push({ in: "label", at: merge(label) });
  if (line.length) matched.push({ in: "line", at: merge(line) });
  return { score, typo, matched };
}

/** Overlapping stretches joined, in order. */
function merge(spans: [number, number][]): [number, number][] {
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const s of sorted) {
    const last = out.at(-1);
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else out.push([s[0], s[1]]);
  }
  return out;
}

/** Below this many plain matches, the typo tier runs too. */
const FEW = 5;

/**
 * Finds the typed words in the things, best first. A tie goes to what the person uses more, when `use` says. The typo
 * tier runs only when the plain tiers find fewer than five. Nothing typed finds nothing, never everything.
 */
export function findIn<T extends Findable>(prepared: readonly Prepared<T>[], typed: string, use?: (thing: T) => number): { thing: T; match: Match }[] {
  const words = wordsOf(typed);
  if (!words.length) return [];
  const whole = fold(typed.trim()).text;
  const run = (typos: boolean) => {
    const out: { thing: T; match: Match; use: number }[] = [];
    for (const p of prepared) {
      const match = matchOne(p, words, whole, typos);
      if (match) out.push({ thing: p.thing, match, use: use ? use(p.thing) : 0 });
    }
    return out;
  };
  let found = run(false);
  if (found.length < FEW) found = run(true);
  return found.sort((a, b) => b.match.score - a.match.score || b.use - a.use).map(({ thing, match }) => ({ thing, match }));
}
