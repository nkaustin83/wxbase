import { sentencesOf } from "./sentences";

// Step 2.21, release 0.10.0: long words in a Record, such as the report one agent hands the next. They are text, written by a
// person or a model, and never markup that runs. This reads where a paragraph, a heading, a list, code and a text drawing
// begin and end, from the marks people and models write. What it can't read is shown as it was written. Nothing is left out.

export type LongItem = { mark: string; deep: number; words: string };
export type LongBlock =
  | { kind: "heading"; level: number; words: string }
  /** Each line is a line of its own: a break its writer made. quoted: each had a > before it. */
  | { kind: "words"; lines: string[]; quoted?: true }
  | { kind: "list"; items: LongItem[] }
  /** A table a person or a model wrote with bars. right: the columns that stand at the right, as their line of dashes says. */
  | { kind: "table"; head: string[]; rows: string[][]; right: boolean[] }
  /** Code or a text drawing. Its lines are never broken and never joined. named: what its writer put beside the fence. */
  | { kind: "kept"; text: string; named?: string }
  | { kind: "rule" };

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*(.*)$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const ITEM = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
/** A line of a drawing or a table: a line-drawing letter, a row between bars, or a corner and its line. */
const DRAWN = /[\u2500-\u259f]|^\s*\|.*\||^\s*\+[-=+]{2,}/;
/** Words set apart by hand, as in columns. */
const COLUMNS = /\S {3,}\S/;
const INDENTED = /^(?: {4}|\t)/;

/** A first word that begins a line of its own: a time, a number, a path, an address, a commit, a setting, an opening bracket, or a log's level. */
const OWN_LINE = /^(?:[[({<$#@%&]|\S*[\\/=_:@]|\S*\d|(?:trace|debug|info|notice|warn|error|fatal)(?: {2,}|\t))/i;
const ENDS_THERE = /[.!?:;][)"'”’*`]*$/;
/** A word that leads on to the next, so a line that ends with one was broken by a width. */
const LEADS_ON = /(?:,|\b(?:a|an|and|are|as|at|by|for|from|in|into|is|it|its|of|on|or|that|the|their|this|to|was|were|which|with))$/i;
const firstWord = (l: string): string => /^\S+/.exec(l)?.[0].toLowerCase() ?? "";

/**
 * Step 2.29: whether the break after a line was made by a width, in the middle of a sentence. A log, a list of paths and one
 * sentence to a line have lines as long as a paragraph's, and each of their breaks is their writer's own.
 */
const midSentence = (line: string, next: string): boolean => !OWN_LINE.test(next) && !ENDS_THERE.test(line) && (/^[*_`"'“‘(]*\p{Ll}/u.test(next) || LEADS_ON.test(line));

/**
 * Lines a machine broke at a width are one paragraph again. Any other break is its writer's own. At least half of the breaks must
 * be in the middle of a sentence, since a name or a number may begin a line of a paragraph too. Lines that begin alike are records.
 */
function linesOf(lines: readonly string[]): string[] {
  const own = lines.map((l) => l.trim());
  const breaks = own.length - 1;
  if (breaks < 1 || !own.slice(0, -1).every((l) => l.length >= 60 && l.length <= 130)) return own;
  const count = (is: (line: string, next: string) => boolean) => own.slice(1).filter((next, i) => is(own[i] ?? "", next)).length;
  const alike = count((line, next) => firstWord(line) === firstWord(next));
  return alike * 2 <= breaks && count(midSentence) * 2 >= breaks ? [own.join(" ")] : own;
}

const dedent = (lines: readonly string[]): string => {
  const least = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)?.[0].length ?? 0));
  return lines.map((l) => l.slice(Number.isFinite(least) ? least : 0).trimEnd()).join("\n");
};

/** The first and the last drawn line of a run of lines, or null. A tree's first line has no line of its own, so it is taken in. */
function drawingIn(lines: readonly string[]): [number, number] | null {
  const columns = lines.filter((l) => COLUMNS.test(l) && !ITEM.test(l)).length >= 2;
  const is = (l: string) => DRAWN.test(l) || (columns && COLUMNS.test(l));
  let first = lines.findIndex(is);
  if (first < 0) return null;
  const last = lines.length - 1 - [...lines].reverse().findIndex(is);
  if (first > 0 && !/[.:!?]\s*$/.test(lines[first - 1] ?? "")) first--;
  return [first, last];
}

const BARS = /^\s*\|.*\|\s*$/;
const cellsBetween = (line: string): string[] => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.replaceAll("\\|", "|").trim());

/** A table: its names, a line of dashes, and rows between bars. Anything else with bars in it is a drawing, and is kept. */
function tableOf(lines: readonly string[]): LongBlock | null {
  const [head = "", dashes = ""] = lines;
  const under = cellsBetween(dashes);
  if (lines.length < 2 || !lines.every((l) => BARS.test(l)) || !under.every((c) => /^:?-+:?$/.test(c))) return null;
  const rows = lines.slice(2).map(cellsBetween);
  const names = cellsBetween(head);
  // A row with more cells than names would lose some, so such a table stays as it was written.
  if (names.length !== under.length || rows.some((r) => r.length > names.length)) return null;
  // A column of numbers stands at the right, said so or not.
  const number = (i: number) => rows.length > 0 && rows.every((r) => /^[-+$]?[\d,.]+%?$/.test(r[i] ?? ""));
  return { kind: "table", head: names, rows, right: under.map((c, i) => /[^:]:$/.test(c) || number(i)) };
}

function listOf(lines: readonly string[]): LongItem[] {
  const items: LongItem[] = [];
  for (const l of lines) {
    const m = ITEM.exec(l);
    const last = items[items.length - 1];
    if (m) items.push({ mark: /\d/.test(m[2] ?? "") ? (m[2] ?? "") : "•", deep: Math.min(4, Math.floor((m[1] ?? "").replace(/\t/g, "  ").length / 2)), words: (m[3] ?? "").trim() });
    else if (last) last.words = `${last.words} ${l.trim()}`;
  }
  return items;
}

/** A run of lines with no empty one between: words, a list, a drawing, or words and then one of them. */
function runOf(lines: readonly string[], afterList: boolean): LongBlock[] {
  if (!lines.length) return [];
  if (lines.every((l) => INDENTED.test(l)) && !afterList) return [{ kind: "kept", text: dedent(lines) }];
  if (lines.every((l) => /^\s*>/.test(l))) return [{ kind: "words", quoted: true, lines: linesOf(lines.map((l) => l.replace(/^\s*>\s?/, ""))) }];
  const drawn = drawingIn(lines);
  if (drawn) {
    // The line before is taken in with a tree, and not with a table: its names are its first line.
    const from = lines.slice(drawn[0], drawn[1] + 1).findIndex((l) => BARS.test(l)) === 1 && tableOf(lines.slice(drawn[0] + 1, drawn[1] + 1)) ? drawn[0] + 1 : drawn[0];
    const held = lines.slice(from, drawn[1] + 1);
    return [...runOf(lines.slice(0, from), afterList), tableOf(held) ?? { kind: "kept", text: dedent(held) }, ...runOf(lines.slice(drawn[1] + 1), false)];
  }
  const at = lines.findIndex((l) => ITEM.test(l));
  if (at < 0) return [{ kind: "words", lines: linesOf(lines) }];
  return [...runOf(lines.slice(0, at), afterList), { kind: "list", items: listOf(lines.slice(at)) }];
}

export function blocksOf(text: string): LongBlock[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: LongBlock[] = [];
  // Empty lines since the last block. A drawing may hold some, and a list may have one between its items.
  let gap = 0;
  let loose = false;
  const add = (b: LongBlock) => {
    const last = out[out.length - 1];
    if (last?.kind === "kept" && b.kind === "kept" && loose && b.named === undefined) last.text += `${"\n".repeat(gap + 1)}${b.text}`;
    else if (last?.kind === "list" && b.kind === "list") last.items.push(...b.items);
    else out.push(b);
    loose = b.kind === "kept";
    gap = 0;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      gap++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const mark = fence[1] ?? "```";
      const shut = new RegExp(`^ {0,3}${mark[0]}{${mark.length},}\\s*$`);
      const held: string[] = [];
      // One that is never closed holds the rest: a report may stop partway, and its words are still shown.
      for (i++; i < lines.length && !shut.test(lines[i] ?? ""); i++) held.push((lines[i] ?? "").trimEnd());
      const named = (fence[2] ?? "").trim();
      add({ kind: "kept", text: held.join("\n"), ...(named ? { named } : {}) });
      loose = false;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading?.[2]) {
      add({ kind: "heading", level: (heading[1] ?? "#").length, words: heading[2] });
      continue;
    }
    if (RULE.test(line)) {
      add({ kind: "rule" });
      continue;
    }
    const run = [line];
    while (i + 1 < lines.length) {
      const next = lines[i + 1] ?? "";
      if (!next.trim() || FENCE.test(next) || HEADING.test(next) || RULE.test(next)) break;
      run.push(next);
      i++;
    }
    const last = out[out.length - 1];
    // Under a list and set in, it is more of the list's last item.
    if (last?.kind === "list" && gap && run.every((l) => /^(?: {2}|\t)/.test(l)) && !ITEM.test(run[0] ?? "") && !drawingIn(run)) {
      const item = last.items[last.items.length - 1];
      if (item) item.words = `${item.words} ${run.map((l) => l.trim()).join(" ")}`;
      gap = 0;
      continue;
    }
    for (const b of runOf(run, last?.kind === "list")) add(b);
  }
  return out;
}

/** Whether words have parts of their own: a list, code, a table, or more than one paragraph. Step 2.23. */
export const hasParts = (text: string): boolean => {
  const all = blocksOf(text);
  return all.length > 1 || all.some((b) => b.kind !== "words");
};

/** About how many letters of a report are drawn before a person asks for more. Step 2.29. */
export const FIRST_PART = 40_000;

const total = (all: readonly string[]) => all.reduce((n, w) => n + w.length, 0);
const lettersIn = (b: LongBlock): number =>
  b.kind === "rule" ? 1 : b.kind === "kept" ? b.text.length : b.kind === "words" ? total(b.lines) : b.kind === "list" ? total(b.items.map((i) => i.words)) : b.kind === "table" ? total(b.head) + total(b.rows.flat()) : b.words.length;

/** The first of these that fit the room, and at least one. */
function firstThatFit<T>(all: readonly T[], room: number, size: (t: T) => number): T[] {
  let left = room;
  const end = all.findIndex((t) => (left -= size(t)) < 0);
  return all.slice(0, end < 0 ? all.length : Math.max(1, end));
}

/** A paragraph that is longer than a whole part ends at a word. */
const cutAtWord = (line: string, room: number): string => (line.length <= room ? line : line.slice(0, Math.max(line.lastIndexOf(" ", room), 0) || room).replace(/[\ud800-\udbff]$/, ""));

/** The start of a block that is longer than its room, cut between its lines, its items or its rows. */
function startOf(b: LongBlock, room: number): LongBlock {
  if (b.kind === "kept") return { ...b, text: firstThatFit(b.text.split("\n"), room, (l) => l.length + 1).join("\n") };
  if (b.kind === "words") return { ...b, lines: firstThatFit(b.lines, room, (l) => l.length).map((l) => cutAtWord(l, room)) };
  if (b.kind === "list") return { ...b, items: firstThatFit(b.items, room, (i) => i.words.length).map((i) => ({ ...i, words: cutAtWord(i.words, room) })) };
  if (b.kind === "table") return { ...b, rows: firstThatFit(b.rows, room - total(b.head), total) };
  return b;
}

/**
 * Step 2.29: the first part of a report, and how many letters it has in all. A report has no largest size, since a page never
 * refuses one or cuts one in silence. One of a million letters took the page seconds to draw. A little more than a part is drawn
 * whole, so a person is never asked to press for a few lines.
 */
export function firstPart(blocks: readonly LongBlock[], room: number): { blocks: readonly LongBlock[]; shown: number; all: number } {
  const all = blocks.reduce((n, b) => n + lettersIn(b), 0);
  if (all <= room * 1.25) return { blocks, shown: all, all };
  const out: LongBlock[] = [];
  let shown = 0;
  for (const b of blocks) {
    const size = lettersIn(b);
    if (shown + size > room) {
      // A short block waits for the next part. A long one shows its start, or a part could be almost empty.
      if (!out.length || size > room / 4) {
        const start = startOf(b, room - shown);
        out.push(start);
        shown += lettersIn(start);
      }
      break;
    }
    out.push(b);
    shown += size;
  }
  return { blocks: out, shown, all };
}

export type Run = { words: string; as?: "code" | "strong" };

const MARKS = /(`+)(.+?)\1|\*\*(\S(?:.*?\S)?)\*\*/g;
/** Stands for a space inside code while a paragraph is cut into sentences, so no sentence ends in the middle of code. */
const HELD = "\ue000";

const runsOf = (words: string): Run[] => {
  const runs: Run[] = [];
  let at = 0;
  for (const m of words.matchAll(MARKS)) {
    if (m.index > at) runs.push({ words: words.slice(at, m.index) });
    runs.push(m[1] ? { words: (m[2] ?? "").trim().replace(/\s/g, HELD), as: "code" } : { words: m[3] ?? "", as: "strong" });
    at = m.index + m[0].length;
  }
  if (at < words.length) runs.push({ words: words.slice(at) });
  return runs;
};

/**
 * A line's sentences, each as its runs: plain words, code, and words set strong. The marks come off first, the plain words are
 * cut into sentences, and the marks are laid back over them. So one strong run may cover two sentences.
 */
export function sentencesInRuns(line: string): Run[][] {
  const runs = runsOf(line);
  const plain = runs.map((r) => r.words).join("");
  let from = 0;
  return sentencesOf(plain).map((s) => {
    const start = plain.indexOf(s, from);
    from = start + s.length;
    let at = 0;
    return runs.flatMap((r) => {
      const words = plain.slice(Math.max(start, at), Math.max(start, Math.min(from, at + r.words.length)));
      at += r.words.length;
      return words ? [{ ...r, words: words.replaceAll(HELD, " ") }] : [];
    });
  });
}

/**
 * What stands over code: what its writer put beside the fence, without the machine's word for its language. "ts count/match.ts"
 * is shown as count/match.ts, and "ts" alone shows nothing. Someone who can't see it hears it all.
 */
export const captionOf = (named: string | undefined): string | undefined => named?.replace(/^[\w+#.-]{1,16}(?:\s+|$)/, (word) => (/[./]/.test(word) ? word : "")).trim() || undefined;

/** Whether a kept text is drawn with line letters. Its rows then touch, so an upright line has no gaps. */
export const isDrawing = (text: string): boolean => /[\u2500-\u259f]/.test(text);

export type Cell = { text: string; wide?: 1 | 2 };

/** What the fonts of a look draw at one width: letters, line-drawing, blocks, and plain arrows. */
const EVEN = "\\u0000-\\u024f\\u2010-\\u2027\\u2190-\\u2195\\u2500-\\u259f";
const ODD = new RegExp(`(?:\\p{Extended_Pictographic}\\ufe0f?(?:\\u200d\\p{Extended_Pictographic}\\ufe0f?)*|[^${EVEN}\\p{M}])\\p{M}*`, "gu");
const ALL_EVEN = new RegExp(`^[${EVEN}]+$`, "u");
const TWO = /\p{Emoji_Presentation}|\ufe0f|[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]|[\u{20000}-\u{3fffd}]/u;

/**
 * A line of code or of a drawing, cut where a letter may not be as wide as the others. An arrowhead or a check mark comes from
 * another font, at another width, and pushed the rest of its line out of place. Each gets a cell: one letter wide, or two.
 */
export function cellsOf(line: string): Cell[] {
  const cells: Cell[] = [];
  let at = 0;
  for (const m of line.matchAll(ODD)) {
    // A few odd letters are inside the even set, such as a copyright sign. They keep the font's own width.
    if (ALL_EVEN.test(m[0])) continue;
    if (m.index > at) cells.push({ text: line.slice(at, m.index) });
    cells.push({ text: m[0], wide: TWO.test(m[0]) ? 2 : 1 });
    at = m.index + m[0].length;
  }
  if (at < line.length) cells.push({ text: line.slice(at) });
  return cells;
}
