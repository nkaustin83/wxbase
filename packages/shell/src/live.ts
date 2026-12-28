// Step 2.23, rows A1, J10 and S8: an answer that is still being written. Its words ride on the port's status, Nate's pick on
// live-words-where. The page reads the status without them, so words that arrive draw one small part again, and nothing else.
// What was asked and has not ended is kept in the tab, so a reload finds how each turn ended, or says that it was cut off.
import type { AgentPort, Asking, PortStatus, PortTurn, Ref, Used } from "@wxbase/contracts";
import { useSyncExternalStore } from "react";
import type { KeyStore } from "./settings";

/**
 * One ask this page sent that has not ended. `typed`: as it stood in the box, with the agent's tag. `chat`: asked in the chat, not
 * fired from the dock. `talk`: the chat it was asked in, so its answer lands there and in no other. `soFar`: what had come, for a reload.
 * `by`, release 0.11.0: the person's own plan it was asked of, by name, in the desktop window.
 */
export type Pending = { turn: string; talk: string; words: string; typed: string; chat: boolean; refs: Ref[]; soFar?: string | undefined; by?: string | undefined };

const mark = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
/** The name a page gives a turn, and a chat. No two are the same, in any tab or on any device. */
export const newTurnId = () => `turn-${mark()}`;
export const newTalkId = () => `talk-${mark()}`;

/** The port's status with no words on it: the same one until the turn, its stage or its project is another. */
export function steadyStatus(port: Pick<AgentPort, "status">): () => PortStatus {
  let held: PortStatus = null;
  return () => {
    const s = port.status();
    if (!s) held = null;
    else if (!held || held.turn !== s.turn || held.stage !== s.stage || held.project !== s.project) held = { turn: s.turn, stage: s.stage, ...(s.project === undefined ? {} : { project: s.project }) };
    return held;
  };
}

/** How often words that arrive are drawn again. An agent sends far more pieces than an eye can follow. */
const DRAW_MS = 80;
/** A port's status, told at most this often. */
const slowly = (port: Pick<AgentPort, "watch">, ms: number) => (tell: () => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = port.watch(() => {
    timer ??= setTimeout(() => {
      timer = undefined;
      tell();
    }, ms);
  });
  return () => {
    clearTimeout(timer);
    stop();
  };
};

export type LiveWords = { watch: (tell: () => void) => () => void; of: (turn: string) => string };
/** The words of an answer that is still being written, for the one part that draws them. */
export const liveWords = (port: Pick<AgentPort, "watch" | "status">): LiveWords => ({
  watch: slowly(port, DRAW_MS),
  of(turn) {
    const s = port.status();
    return s?.turn === turn ? (s.soFar ?? "") : "";
  },
});
export const useSoFar = (live: LiveWords, turn: string): string => useSyncExternalStore(live.watch, () => live.of(turn), () => "");

/** What was asked and had not ended, read back. One it cannot read is left out. */
export const readAsks = (v: unknown): Pending[] =>
  Array.isArray(v) ? v.filter((p): p is Pending => !!p && typeof p.turn === "string" && typeof p.talk === "string" && typeof p.words === "string" && typeof p.typed === "string" && typeof p.chat === "boolean" && Array.isArray(p.refs)) : [];
/** Kept in the tab, for each person. A tab with no room left keeps none of it. */
export const asksKey = (user: string) => `wx.asks.${user}`;
export const asksStore = (tab: KeyStore) => ({
  read(user: string): Pending[] {
    try {
      return readAsks(JSON.parse(tab.getItem(asksKey(user)) ?? "[]"));
    } catch {
      return [];
    }
  },
  write(user: string, asks: readonly Pending[]) {
    try {
      if (asks.length) tab.setItem(asksKey(user), JSON.stringify(asks));
      else tab.removeItem(asksKey(user));
    } catch {
      // No room. A reload then says less about what was cut off.
    }
  },
});

/** How long a plug may take to say whether it still has a turn. One that says nothing would leave the page silent for good. */
const HAS_MS = 30_000;
/** Asks the plug for a turn from before a reload. Null: it does not have it, or it never said. */
export function pickedUp(port: Pick<AgentPort, "pickUp" | "status">, asking: Asking, turn: string, ms = HAS_MS): Promise<PortTurn | null> {
  if (!port.pickUp) return Promise.resolve(null);
  return new Promise((done) => {
    // One that is at work on it takes the time it needs.
    const timer = setTimeout(() => {
      if (port.status()?.turn !== turn) done(null);
    }, ms);
    port.pickUp?.(asking, turn).then(done, () => done(null)).finally(() => clearTimeout(timer));
  });
}

/** How often the words so far are written to the tab. A reload writes them once more, as the page goes. */
const KEEP_MS = 500;
/** Keeps what has not ended, with the words that came. `set` when an ask goes in or ends. `start` while the page is there. */
export function askKeeper(port: Pick<AgentPort, "watch" | "status">, tab: KeyStore, user: string) {
  const store = asksStore(tab);
  let asks: readonly Pending[] = store.read(user);
  const put = () => {
    const s = port.status();
    if (s?.soFar) asks = asks.map((p) => (p.turn === s.turn ? { ...p, soFar: s.soFar } : p));
    store.write(user, asks);
  };
  return {
    /** What has not ended, with the words that came until now. */
    now(): readonly Pending[] {
      put();
      return asks;
    },
    set(next: readonly Pending[]) {
      // The words that came stay with their ask: the page's own list does not hold them.
      const had = new Map(asks.map((p) => [p.turn, p.soFar]));
      asks = next.map((p) => ({ ...p, soFar: p.soFar ?? had.get(p.turn) }));
      put();
    },
    start() {
      const stop = slowly(port, KEEP_MS)(put);
      window.addEventListener("pagehide", put);
      return () => {
        put();
        window.removeEventListener("pagehide", put);
        stop();
      };
    },
  };
}

const FENCE = /^\s*(?:```|~~~)/;
const HEAD = /^\s*#{1,6}\s+/;
const ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;
const ROW = /^\s*\|/;
/** A line's words, with none of the marks it is written with: for a heading, a list, a table, a quote, bold, code or a link. */
const plain = (line: string): string =>
  (ROW.test(line) ? (/^[\s|:-]+$/.test(line) ? "" : line.split("|").map((c) => c.trim()).filter(Boolean).join(", ")) : line.replace(HEAD, "").replace(/^\s*(?:[-*+]\s+|>\s*)/, ""))
    .replace(/\[([^\]]+)\]\([^)\s]*\)?/g, "$1")
    .replace(/\*\*|`/g, "")
    .trim();
const ends = (w: string) => /[.!?:;,…]$/.test(w);
/** An answer as one run of words, for where there is one line. A heading leads into what it is over, and each thing in a list ends. */
export const oneLine = (words: string): string => {
  const all = words.split("\n").filter((l) => !FENCE.test(l));
  return all
    .map((l, i) => {
      const w = plain(l);
      if (!w || i === all.length - 1 || ends(w)) return w;
      const next = all[i + 1] ?? "";
      if (HEAD.test(l)) return `${w}:`;
      const goes = next.trim() && !ITEM.test(next) && !ROW.test(next);
      return (ITEM.test(l) || ROW.test(l)) && !goes ? `${w}.` : w;
    })
    .filter(Boolean)
    .join(" ");
};
/** Cut at a word, when it is longer than `most`. */
const upTo = (words: string, most: number) => (words.length <= most ? words : `${words.slice(0, words.lastIndexOf(" ", most) > 0 ? words.lastIndexOf(" ", most) : most)}…`);
/** What an answer starts with: its heading, and the first of what it says under it. */
export const firstLine = (words: string, most = 240): string => {
  const parts = words.trim().split(/\n\s*\n/);
  const says = parts.findIndex((p) => p.split("\n").some((l) => plain(l) && !HEAD.test(l) && !FENCE.test(l)));
  return upTo(oneLine(parts.slice(0, says < 0 ? 1 : says + 1).join("\n\n")), most);
};
/** The newest words of one, on one line. */
export const lastWords = (words: string, letters = 240): string => {
  const line = oneLine(words.slice(-letters * 2));
  return line.length <= letters ? line : line.slice(line.indexOf(" ", line.length - letters) + 1);
};
/**
 * The words so far, without what is not yet anything: a list's mark with no words, a table until its first row is whole, and bold or
 * code that has not closed. Each showed for a moment as the marks it is written with. In a block of code every mark is its own.
 */
export function drawable(words: string): string {
  const all = words.split("\n");
  if (all.filter((l) => FENCE.test(l)).length % 2) return words;
  const last = () => all.at(-1) ?? "";
  if (/^\s*(?:[-*+]|\d+[.)]|#{1,6}|>)?\s*$/.test(last())) all.pop();
  else if (ROW.test(last())) all.pop();
  const rows = all.length - 1 - all.findLastIndex((l) => !ROW.test(l));
  const whole = rows === 1 ? all.slice(0, -1) : all;
  const line = whole.at(-1);
  if (line === undefined) return "";
  const open = (w: string, mark: string) => (w.split(mark).length % 2 ? w : `${w.slice(0, w.lastIndexOf(mark))}${w.slice(w.lastIndexOf(mark) + mark.length)}`);
  return [...whole.slice(0, -1), open(open(line.replace(/(^|\s)\*$/, "$1"), "**"), "`")].join("\n");
}
/** Whether an answer needs more than the dock's one line, row A1. */
const ONE_LINE = 120;
export const isLong = (words: string): boolean => words.trim().includes("\n") || words.trim().length > ONE_LINE;

const whole = new Intl.NumberFormat("en-US");
/** What an answer read and wrote on the person's plan, for the line under it. An answer with no count says so. */
export const usedWords = (by: string | undefined, used: Used | undefined): string =>
  !by ? "" : `${by}, your plan. ${used ? `Read ${whole.format(used.read)} ${used.read === 1 ? "token" : "tokens"}. Wrote ${whole.format(used.wrote)}.` : "It gave no count of what it read."}`;
