import type { Person, Proposal, Ref, Used } from "@wxbase/contracts";
import { Button, cx } from "@wxbase/ui";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { asksKey, drawable, firstLine, type LiveWords, newTalkId, usedWords, useSoFar } from "./live";
import { hereKey } from "./left-here";
import { LongWords } from "./long";
import { Sentences } from "./sentences";
import type { KeyStore } from "./settings";
import type { Talk } from "./talk";

// The dock's chat. Step 1.35. Row S7e, from Dec 7: a talk with the agent that has no anchor is a chat, and chat is said
// of nothing else. This file is the dock's chat parts, the one place the copy check lets the word through.
//
// Row A1, Nate's picks of Dec 7: the dock has four sizes, and one chat moves between them with nothing lost. Fire is the
// default: no chat opens. Tagging the agent, or the toggle, opens the chat at the last size the person used. In the side
// pane it is on the Work tab, row W2. In Split it takes the stage's left column, row S16. In Full it is the whole stage,
// with a way back that names the place. Esc steps down one size: Full, Split, the side pane, Fire. A size is not a
// visit, row S20, and it never changes by itself, row S10. A chat scrolls, row S12.

/** Where the chat is, while it is open. Closed is Fire. */
export type ChatSize = "side" | "split" | "full";
export const chatSizes: readonly ChatSize[] = ["side", "split", "full"];

/**
 * One line of the chat. Each names who said it, row S7b. A draft that waits for a yes rides with its line. `refs` are the
 * records the agent read or changed for it, step 1.42: with nothing in the tray, Save as record offers them as its anchor.
 * `cut`, step 2.23: an answer that did not reach its end, by the person's Stop, or lost as the page went. Its words are what had come,
 * or none. `why`, step 2.32: when the agent itself broke, its plug's words for it. `turn`: the ask it belongs to, on the question and on its answer. `came`: what the person said to its draft.
 * `by`, release 0.11.0: the person's own plan that gave this answer, by name, and `used`, what it read. Without it, the app's agent did.
 */
export type ChatLine = { id: string; who: "you" | "agent"; words: string; at: string; proposal?: Proposal; refs?: Ref[]; cut?: Cut; why?: string; turn?: string; came?: "yes" | "no"; by?: string; used?: Used };
export type Cut = "stopped" | "lost";

/** A chat saved as a chat, step 1.42: on the side pane's Kept tab, for this person alone, on this device. `talk`: the agent's own thread of it. */
export type KeptChat = { id: string; name: string; at: string; lines: ChatLine[]; talk?: string };

/**
 * The chat as it stands. One chat, row S7e: one waits unsaved at a time. `kept` names the kept chat it is, when it was
 * saved as a chat or opened from the Kept tab. Nate's answer on save-kept-reopen: what is added to it is kept with it.
 * `talk`, step 2.23: its name for the agent, which goes with each ask. An emptied chat is a new talk, so the agent starts afresh.
 */
export type ChatState = { open: boolean; size: ChatSize; last: ChatSize; lastStage: "split" | "full"; lines: ChatLine[]; kept: { id: string; name: string } | null; talk: string };

export type ChatEvent =
  | { type: "open" }
  | { type: "size"; size: ChatSize }
  | { type: "down" }
  | { type: "swap" }
  | { type: "close" }
  | { type: "clear" }
  | { type: "line"; line: ChatLine }
  /** Step 2.23: a yes or a no to a draft that one of its lines made. */
  | { type: "came"; proposal: string; came: "yes" | "no" }
  /** Saved as a chat, by its name. Step 1.42. */
  | { type: "keep"; id: string; name: string }
  /** A kept chat, opened from the Kept tab: it is the chat again, at the last size used. */
  | { type: "load"; chat: KeptChat }
  /** New chat: an empty one, where this one was. Nate's answer on save-new-chat: an unsaved one is saved or cleared first. */
  | { type: "new" };

export const freshChat = (kept: { last: ChatSize; lastStage: "split" | "full" } = { last: "side", lastStage: "split" }): ChatState => ({
  open: false,
  size: kept.last,
  last: kept.last,
  lastStage: kept.lastStage,
  lines: [],
  kept: null,
  talk: newTalkId(),
});
/** The chat with nothing in it: a new one, where this one was. */
export const emptied = (s: ChatState): ChatState => ({ ...s, lines: [], kept: null, talk: newTalkId() });

/** A line put where it belongs: an answer under its own question, though another was asked while it was being written. */
export function withLine(lines: readonly ChatLine[], line: ChatLine): ChatLine[] {
  const its = line.who === "agent" && line.turn ? lines.findLastIndex((l) => l.turn === line.turn) : -1;
  return its < 0 ? [...lines, line] : [...lines.slice(0, its + 1), line, ...lines.slice(its + 1)];
}
/** The newest line that made a draft. An app that starts its names again after a reload may give two of them one name. */
const madeBy = (lines: readonly ChatLine[], proposal: string): ChatLine | undefined => lines.findLast((l) => l.proposal?.id === proposal);
export const withCame = (lines: readonly ChatLine[], proposal: string, came: "yes" | "no"): ChatLine[] => {
  const its = madeBy(lines, proposal);
  return lines.map((l) => (l === its ? { ...l, came } : l));
};

const at = (s: ChatState, size: ChatSize): ChatState => ({ ...s, open: true, size, last: size, lastStage: size === "side" ? s.lastStage : size });

/**
 * What one act does to the chat. Nothing here changes a size by itself: each event is the person's own act.
 * - open: the last size used. Row A1's tag and toggle.
 * - down: Esc. Full, Split, the side pane, then Fire, where the chat closes and waits.
 * - swap: from the side pane, to the stage at Split or Full, whichever was used last. From the stage, to the side pane.
 * - close: Fire. The chat waits, row S7e, until it is saved or cleared. Clear throws it away.
 * - keep: saved as a chat. It is kept, so closed it no longer waits. load: a kept chat is the chat again. new: an empty one.
 */
export function chatStep(s: ChatState, e: ChatEvent): ChatState {
  switch (e.type) {
    case "open":
      return at(s, s.last);
    case "size":
      return at(s, e.size);
    case "down":
      if (!s.open) return s;
      return s.size === "full" ? at(s, "split") : s.size === "split" ? at(s, "side") : { ...s, open: false };
    case "swap":
      return at(s, s.size === "side" ? s.lastStage : "side");
    case "close":
      return { ...s, open: false };
    case "clear":
      return { ...emptied(s), open: false };
    case "line":
      return { ...s, lines: withLine(s.lines, e.line) };
    case "came":
      return { ...s, lines: withCame(s.lines, e.proposal, e.came) };
    case "keep":
      return { ...s, kept: { id: e.id, name: e.name } };
    case "load":
      return { ...at(s, s.last), lines: e.chat.lines, kept: { id: e.chat.id, name: e.chat.name }, talk: e.chat.talk ?? newTalkId() };
    case "new":
      return emptied(s);
  }
}

/** A closed chat with lines in it waits at the dock, until it is saved or cleared. Row A1, Nate's answer on a1-wait-words. */
export const chatWaits = (s: ChatState) => !s.open && s.lines.length > 0 && !s.kept;

/** Whether starting another, or opening a kept one, has to ask first: this one has lines and is not saved. Row S7e. */
export const chatUnsaved = (s: ChatState) => s.lines.length > 0 && !s.kept;

/** A chat's first ask, as the name or title it starts with. Nate's answer on save-kept-name. */
export const firstAsk = (lines: readonly ChatLine[], most = 80) => {
  const w = (lines.find((l) => l.who === "you")?.words ?? "").replace(/\s+/g, " ").trim();
  return w.length > most ? `${w.slice(0, most - 1).trimEnd()}…` : w;
};

/** The records the agent read or changed in the chat, once each, in the order it met them. Row S7e's anchor with no tray. */
export const chatRecords = (lines: readonly ChatLine[]): Ref[] => {
  const seen = new Map<string, Ref>();
  for (const l of lines) for (const r of l.refs ?? []) if (!seen.has(`${r.app}/${r.type}/${r.id}`)) seen.set(`${r.app}/${r.type}/${r.id}`, r);
  return [...seen.values()];
};

const keptKeyOf = (user: string) => `wx.kept-chats.${user}`;
/** Chats saved as chats, for each person, on this device. Row S7e: on the side pane's Kept tab, theirs alone. Newest first. */
export function keptChatStore(store: KeyStore) {
  return {
    read(user: string): KeptChat[] {
      try {
        const v: unknown = JSON.parse(store.getItem(keptKeyOf(user)) ?? "[]");
        if (!Array.isArray(v)) return [];
        return v.filter((c): c is KeptChat => !!c && typeof c.id === "string" && typeof c.name === "string" && typeof c.at === "string" && Array.isArray(c.lines));
      } catch {
        return [];
      }
    },
    write: (user: string, chats: readonly KeptChat[]) => store.setItem(keptKeyOf(user), JSON.stringify(chats)),
  };
}

const sizeKeyOf = (user: string) => `wx.chat-size.${user}`;
/** Row S10: the last size used, and the last at the stage, kept for each person on this device. */
export function chatSizeStore(store: KeyStore) {
  return {
    read(user: string): { last: ChatSize; lastStage: "split" | "full" } {
      const [last, lastStage] = (store.getItem(sizeKeyOf(user)) ?? "").split(" ");
      return {
        last: chatSizes.includes(last as ChatSize) ? (last as ChatSize) : "side",
        lastStage: lastStage === "full" ? "full" : "split",
      };
    },
    write: (user: string, s: ChatState) => store.setItem(sizeKeyOf(user), `${s.last} ${s.lastStage}`),
  };
}

/** A chat as it stood, read back. Null when it is no chat. */
export function readChat(x: unknown): ChatState | null {
  const v = x as Partial<ChatState> | null | undefined;
  if (!v || !Array.isArray(v.lines) || typeof v.talk !== "string" || !chatSizes.includes(v.size as ChatSize) || !chatSizes.includes(v.last as ChatSize)) return null;
  return { open: v.open === true, size: v.size as ChatSize, last: v.last as ChatSize, lastStage: v.lastStage === "full" ? "full" : "split", lines: v.lines, kept: v.kept ?? null, talk: v.talk };
}
/** Step 2.24: where chats that were not saved are kept on the device, and the name of the lock the tab that has one holds. open-chats.ts. */
export const openChatsKey = (user: string) => `wx.open-chats.${user}`;
export const talkLockName = (talk: string) => `wx.chat.${talk}`;
const tabKeyOf = (user: string) => `wx.chat-tab.${user}`;
/**
 * Row S8, step 2.23: the chat as it stands, kept in the tab. A reload brings it back open or closed, at its size, with every line.
 * Until then a reload dropped it, and the dock said so. It stays in the tab, and on the device, as Nate picked on Dec 23.
 */
export function chatTabStore(tab: KeyStore) {
  return {
    read(user: string): ChatState | null {
      try {
        return readChat(JSON.parse(tab.getItem(tabKeyOf(user)) ?? "null"));
      } catch {
        return null;
      }
    },
    write(user: string, s: ChatState) {
      try {
        if (s.lines.length || s.open) tab.setItem(tabKeyOf(user), JSON.stringify(s));
        else tab.removeItem(tabKeyOf(user));
      } catch {
        // The tab has no room left. The chat goes on, and a reload brings back the one written last.
      }
    },
  };
}

/**
 * What a person's open chat, asks and open pane were kept under before they signed in, as for a visitor, is theirs now, and leaves the old name, so
 * the next visitor in this tab does not get it. Step 2.12 does the same for what is kept on the device.
 */
export function tabJoins(tab: KeyStore, was: string | undefined, user: string) {
  if (was === undefined || was === user) return;
  for (const key of [tabKeyOf, asksKey, hereKey]) {
    const old = tab.getItem(key(was));
    if (old !== null && tab.getItem(key(user)) === null) tab.setItem(key(user), old);
    tab.removeItem(key(was));
  }
}

/** The dock's chat words, in one place. */
export const CHAT_WORDS = {
  toggle: "Chat",
  title: (agent: string) => `Chat with ${agent}`,
  empty: (agent: string) => `Ask ${agent} anything about this app. Each line says who said it. Esc makes it smaller.`,
  /** A phone has one size of chat and no Esc key, so its words say neither. */
  emptyPhone: (agent: string) => `Ask ${agent} anything about this app. Each line says who said it.`,
  waits: "A chat waits.",
  // Step 2.23, words that arrive, and an answer that did not reach its end.
  writing: "Still writing.",
  stopped: "Stopped. Nothing was done.",
  cut: "Cut off before it ended.",
  /** None of its words came, so nobody here knows how far it got. */
  cutUnknown: "Cut off before it ended. If it was to change something, look before you ask again.",
  again: "Ask again",
  readAll: "Read all of it",
  readCame: "Read what came",
  // On a phone's bottom row, in the ask box.
  ready: "An answer is ready.",
  wasCut: "An answer was cut off.",
  // A draft one of its lines made.
  waitsYes: "It waits for your yes.",
  saidYes: "You said yes.",
  saidNo: "You said no. Nothing was done.",
  noLonger: "It no longer waits here.",
  sizes: { side: "Side pane", split: "Split", full: "Full" } satisfies Record<ChatSize, string>,
  close: "Close the chat",
  /** The field at a phone's chat's foot, Nate's pick on phone-chat-layer. */
  field: "Write to the chat, or hold the mic",
  /** Step 2.25: where talking does not work. */
  typed: "Write to the chat",
  you: "You",
  /** Row S24: the keys page's row for Esc in the chat. */
  esc: "Make the chat one size smaller: Full, Split, side pane, then closed. A closed chat waits. In the chat, and in the ask box while the chat is open.",
  // Step 1.42, Save. Nate's answers of Dec 8, kept in docs/build/rulings/2026-12-08-save-answers.md.
  save: "Save",
  newChat: "New chat",
  keptAs: (name: string) => `Kept as ${name}`,
  saveWhat: "Save this chat",
  saveHow: "As chat keeps it on your Kept tab, for you alone. As record puts all of it on records, as a thread, and that goes one way.",
  saveHowKept: "It is kept on your Kept tab. As record puts all of it on records, as a thread, and that goes one way.",
  asChat: "As chat",
  asRecord: "As record",
  back: "Back",
  nameLabel: "Its name",
  nameNeeded: "Give it a name.",
  keep: "Save as chat",
  titleLabel: "Its title, on the thread",
  where: "Where it goes",
  onTray: "On the records in the tray:",
  pickRecords: "Nothing is in the tray. Tick the records it goes on. These are the records the agent read or changed in this chat:",
  noRecords: "Nothing is in the tray, and the agent read or changed no record in this chat. Add a record to the tray, then save.",
  recordNeeded: "Tick at least one record.",
  who: "Who is in it, with you",
  nobody: "Pick nobody, and the thread is yours alone.",
  written: "What will be written, all of it:",
  oneWay: "A thread never goes back to a chat.",
  saveRecord: "Save as record",
  first: "This chat is not saved. Save it or clear it first.",
  clear: "Clear",
  // The Kept tab's chats.
  keptChats: "Chats",
  keptChat: (when: string, lines: number) => `A chat · ${lines} ${lines === 1 ? "line" : "lines"} · ${when}`,
  remove: "Remove",
  removeAsk: (lines: number) => `Remove this kept chat? Its ${lines} ${lines === 1 ? "line goes" : "lines go"}, and nothing brings ${lines === 1 ? "it" : "them"} back.`,
  keepIt: "Keep it",
};

/**
 * Step 1.56, Lines' door 17: an app's own words for its chat. The title names the chat, at its head and to a screen
 * reader. The prompt is the line an empty chat shows, the same on a phone. One left out, or blank, is the base's.
 */
export type ChatWords = { title?: string | undefined; prompt?: string | undefined };
export const chatTitle = (agent: string, words?: ChatWords) => words?.title?.trim() || CHAT_WORDS.title(agent);
export const chatPrompt = (agent: string, words?: ChatWords, phone = false) => words?.prompt?.trim() || (phone ? CHAT_WORDS.emptyPhone(agent) : CHAT_WORDS.empty(agent));

/** Whether an element is the chat. What an ask shows leaves it out: the agent has it. */
export const isChat = (el: Element): boolean => el.hasAttribute("data-chat");

/** Row A1: the toggle beside the ask box. Pressed, the chat is open. */
export function ChatToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <Button tone="quiet" data-chat-toggle="" aria-pressed={open} onClick={onToggle} className={cx("shrink-0", open && "border-text")}>
      {CHAT_WORDS.toggle}
    </Button>
  );
}

/**
 * Row A1, Nate's answer on a1-wait-words: "Open and Clear until Save is built". On the ask box's line. Step 1.42, his
 * answer on save-where: Save is there too, beside Open and Clear.
 */
export function ChatWaits({ about, onOpen, onSave, onClear }: { about: string; onOpen: () => void; onSave?: () => void; onClear: () => void }) {
  const button = "wx-btn rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-1 text-text hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)]";
  return (
    <span data-chat-waits="">
      {`${CHAT_WORDS.waits} `}
      {/* Step 2.24: it may be from a tab that is gone, so it says which chat, before a person clears it. */}
      {about ? <span data-chat-waits-about="">{`"${about}" `}</span> : null}
      <button type="button" data-chat-open="" onClick={onOpen} className={button}>
        Open
      </button>{" "}
      {onSave ? (
        <>
          <button type="button" data-chat-save-open="" onClick={onSave} className={button}>
            {CHAT_WORDS.save}
          </button>{" "}
        </>
      ) : null}
      <button type="button" data-chat-clear="" onClick={onClear} className={button}>
        Clear
      </button>{" "}
    </span>
  );
}

/** What an answer that did not reach its end says of itself. */
export const cutWords = (l: { words: string; cut?: Cut | undefined; why?: string | undefined }): string =>
  l.cut === "stopped" ? CHAT_WORDS.stopped : l.cut ? [l.words ? CHAT_WORDS.cut : CHAT_WORDS.cutUnknown, l.why].filter(Boolean).join(" ") : "";
const cameWords = (came: ChatLine["came"]): string => (came === "yes" ? CHAT_WORDS.saidYes : came === "no" ? CHAT_WORDS.saidNo : "");
/** A line's words as a record keeps them: an answer that was cut says so there too, a draft says what came of it, and an answer from a plan of the person's own names it. */
export const lineWords = (l: ChatLine): string => [l.words, cutWords(l), cameWords(l.came), usedWords(l.by, l.used)].filter(Boolean).join("\n\n");

/** What a person typed, line for line. */
const Typed = ({ words }: { words: string }) =>
  words.split("\n").map((l, i) => (
    <span key={i} className="block min-h-[var(--wx-one-line)]">
      <Sentences words={l} />
    </span>
  ));
/** Step 2.23: an agent's words are drawn as a report is, with its lists, its code and its tables. A person's stay as typed. */
const Spoken = ({ who, words }: { who: ChatLine["who"]; words: string }) => (words ? <div data-chat-said="" className="min-w-0">{who === "agent" ? <LongWords text={words} /> : <Typed words={words} />}</div> : null);

/** Row A1, step 2.23: the words of an answer that is still being written. This alone draws again as they come. A screen reader hears the end, from the chat. */
function Arriving({ live, turn, agent, onGrow }: { live: LiveWords; turn: string; agent: string; onGrow: () => void }) {
  const words = drawable(useSoFar(live, turn));
  useEffect(() => {
    if (words) onGrow();
  });
  if (!words) return null;
  return (
    <li data-chat-arriving="" aria-busy="true" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 rounded-sm px-3 py-2 wrap-anywhere">
      <span className="text-xs text-text-2">{agent}</span>
      <Spoken who="agent" words={words} />
      <span className="mt-1 text-xs text-text-2">{CHAT_WORDS.writing}</span>
    </li>
  );
}

export type ChatPanelProps = {
  state: ChatState;
  agent: string;
  /** Release 0.11.0: who answers here now, for the title and the empty chat, when that is a plan of the person's own. None: the agent. */
  speaker?: string | undefined;
  /** Step 1.56, Lines' door 17: the app's own title and prompt. None: the base's. */
  words?: ChatWords | undefined;
  onEvent: (e: ChatEvent) => void;
  /** A draft that waits for a yes, drawn as the work's own card. */
  proposal?: (p: Proposal) => ReactNode;
  /** On a phone the chat is its own screen, Nate's pick on phone-chat-layer, so it offers no size. */
  phone?: boolean;
  /** Step 1.42, Nate's answer on save-where: Save in the chat's head. */
  onSave?: () => void;
  /** Step 1.42, his answer on save-new-chat: New chat in the chat's head, which asks first when this one is not saved. */
  onNew?: () => void;
  /** Step 2.23: the turn asked here that is being answered now, and where its words come from. */
  arriving?: { live: LiveWords; turn: string; by?: string | undefined } | undefined;
  /** Step 2.23: whether a draft one of its lines made still waits for a yes. After a reload it may not. */
  waits?: (p: Proposal) => boolean;
  /** Step 2.23: asks a question again, when its answer was lost. */
  onAgain?: (words: string) => void;
  /** What shows in place of the lines while it is being saved, or while New chat asks first. */
  over?: ReactNode;
  /**
   * In the side pane, which scrolls as a whole: the chat takes its own height, and its lines, or Save's form, scroll
   * within most of the screen. At the stage it fills its column instead. Step 1.42: before, a tall draft below it in the
   * pane squeezed it to a sliver.
   */
  capped?: boolean;
};

/**
 * The sizes the chat's header offers. Rows A1 and S26, Nate on Dec 8: only the sizes it is not. In the side pane it
 * offers none: the pane's Swap, at its top, puts it on the stage, and the stage offers the rest. A phone has one size.
 */
export function chatSizesOffered(size: ChatSize, phone = false): ChatSize[] {
  return phone || size === "side" ? [] : chatSizes.filter((s) => s !== size);
}

/** Step 1.101: how near its end a list counts as at its end. */
const AT_END_PX = 24;

/** The chat itself: who it is with, its sizes, and its lines, which scroll. Row S12. Esc steps down, row A1. */
export function ChatPanel({ state, agent, speaker = agent, words, onEvent, proposal, waits, phone, onSave, onNew, arriving, onAgain, over, capped }: ChatPanelProps) {
  const esc = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    onEvent({ type: "down" });
  };
  const sizes = chatSizesOffered(state.size, phone);
  const title = chatTitle(speaker, words);
  // Step 1.101, row S12: the chat follows its newest line, as a channel does. A person who scrolled back to read stays
  // there, until they say something. A line taller than its room shows from its top.
  const list = useRef<HTMLOListElement>(null);
  const tall = useRef(0);
  const newest = state.lines.at(-1);
  const covered = !!over;
  const follow = (always: boolean) => {
    const ol = list.current;
    const was = tall.current;
    tall.current = ol?.scrollHeight ?? 0;
    if (ol && (always || ol.scrollTop + ol.clientHeight >= was - AT_END_PX)) ol.lastElementChild?.scrollIntoView({ block: "nearest" });
  };
  useEffect(() => {
    if (newest) follow(newest.who === "you");
  }, [newest, covered]);
  // Words that arrive move this list and nothing around it, so a person who reads lower down in the pane stays there. Like a line that
  // is whole, one taller than its room stays at its top.
  const grow = () => {
    const ol = list.current;
    const last = ol?.lastElementChild;
    if (!ol || !last) return;
    const was = tall.current;
    tall.current = ol.scrollHeight;
    if (ol.scrollTop + ol.clientHeight < was - AT_END_PX) return;
    const room = ol.getBoundingClientRect();
    const its = last.getBoundingClientRect();
    ol.scrollTop += Math.max(0, Math.min(its.bottom - room.bottom, its.top - room.top));
  };
  // The question whose answer was lost.
  const again = newest?.cut === "lost" ? (state.lines.find((l) => l.who === "you" && l.turn !== undefined && l.turn === newest.turn) ?? state.lines.findLast((l) => l.who === "you"))?.words : undefined;
  // A screen reader hears each answer as it ends, by its first line. What was there when the chat opened is not news.
  const [there] = useState(() => new Set(state.lines.map((l) => l.id)));
  const heard = state.lines.findLast((l) => l.who === "agent");
  return (
    <section aria-label={title} data-chat="" data-chat-size={state.size} onKeyDown={esc} className={cx("grid gap-2", capped ? "" : "min-h-0 grid-rows-[auto_minmax(0,1fr)]")}>
      <p role="status" className="sr-only">{heard && !there.has(heard.id) ? `${heard.by ?? agent}: ${[firstLine(heard.words), cutWords(heard)].filter(Boolean).join(" ")}` : ""}</p>
      <div className="flex min-w-0 items-baseline gap-1">
        <h2 className="m-0 mr-auto grid text-sm font-label">
          {title}
          {state.kept ? (
            <span data-chat-kept-as="" className="text-xs font-normal text-text-2 wrap-anywhere">
              {CHAT_WORDS.keptAs(state.kept.name)}
            </span>
          ) : null}
        </h2>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
        {onSave && state.lines.length && !over ? (
          <Button tone="quiet" data-chat-save="" onClick={onSave}>
            {CHAT_WORDS.save}
          </Button>
        ) : null}
        {onNew && state.lines.length && !over ? (
          <Button tone="quiet" data-chat-new="" onClick={onNew}>
            {CHAT_WORDS.newChat}
          </Button>
        ) : null}
        {sizes.map((size) => (
          <Button key={size} tone="quiet" data-chat-to={size} onClick={() => onEvent({ type: "size", size })}>
            {CHAT_WORDS.sizes[size]}
          </Button>
        ))}
        </div>
        <Button tone="quiet" edge="end" data-chat-close="" aria-label={CHAT_WORDS.close} onClick={() => onEvent({ type: "close" })}>
          <span aria-hidden="true">×</span>
        </Button>
      </div>
      {over ? (
        <div data-chat-over="" data-scrolls="" className={cx("overflow-y-auto overscroll-contain", capped ? "max-h-[var(--wx-pane-cap)]" : "min-h-0")}>
          {over}
        </div>
      ) : (
      <ol ref={list} data-chat-lines="" data-scrolls="" tabIndex={0} aria-label={title} className={cx("m-0 grid list-none content-start gap-2 overflow-y-auto overscroll-contain p-0 text-sm", capped ? "max-h-[var(--wx-pane-cap)]" : "min-h-0")}>
        {state.lines.length ? (
          state.lines.map((l) => (
            <li key={l.id} data-chat-line={l.who} data-chat-cut={l.cut} className={cx("grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 rounded-sm px-3 py-2 wrap-anywhere", l.who === "you" ? "bg-bg-2" : "")}>
              <span className="text-xs text-text-2">{l.who === "you" ? CHAT_WORDS.you : (l.by ?? agent)}</span>
              <Spoken who={l.who} words={l.words} />
              {l.cut ? (
                <p className="m-0 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-2">
                  <span className="min-w-0"><Sentences words={cutWords(l)} /></span>
                  {l === newest && again && onAgain ? (
                    <Button data-chat-again="" onClick={() => onAgain(again)}>
                      {CHAT_WORDS.again}
                    </Button>
                  ) : null}
                </p>
              ) : null}
              {l.by ? <p data-chat-used="" className="m-0 mt-1 text-xs text-text-2">{usedWords(l.by, l.used)}</p> : null}
              {l.proposal ? <p data-chat-draft="" className="m-0 text-xs text-text-2"><Sentences words={cameWords(l.came) || (waits?.(l.proposal) && l === madeBy(state.lines, l.proposal.id) ? CHAT_WORDS.waitsYes : CHAT_WORDS.noLonger)} /></p> : null}
              {l.proposal && proposal ? proposal(l.proposal) : null}
            </li>
          ))
        ) : (
          <li className="text-text-2"><Sentences words={chatPrompt(speaker, words, phone)} /></li>
        )}
        {arriving ? <Arriving key={arriving.turn} live={arriving.live} turn={arriving.turn} agent={arriving.by ?? agent} onGrow={grow} /> : null}
      </ol>
      )}
    </section>
  );
}

/**
 * Split. Row S16, from Dec 7: one rule for every place. The chat takes the stage's left column, and the place's main
 * content the right, in its narrow form. `side` is that content.
 */
export function ChatSplit({ chat, side }: { chat: ReactNode; side: ReactNode }) {
  return (
    <div data-chat-split="" className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4">
      <div className="grid min-h-0 border-r border-border pr-4">{chat}</div>
      <div data-chat-place="" data-scrolls="" className="@container min-h-0 min-w-0 overflow-y-auto overscroll-contain">
        {side}
      </div>
    </div>
  );
}

/** Full. Row A1: the chat is the whole stage, and a worded way back names the place, like Back to Needs you. */
export function ChatFull({ chat, place, onBack }: { chat: ReactNode; place: string; onBack: () => void }) {
  return (
    <div data-chat-full="" className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-2">
      <div>
        <Button tone="quiet" edge="start" data-chat-back="" onClick={onBack}>
          <span aria-hidden="true">←</span>
          {`Back to ${place}`}
        </Button>
      </div>
      {chat}
    </div>
  );
}

// ---- Step 1.42, Save. Row S7e, Nate's words of Dec 7: "User can save or clear a chat. Closed just persists until saved
// or cleared." And: "Save > options: as chat, as record." His answers of Dec 8: Save in the chat's head and on the line
// where a chat waits; as chat, he types its name, with the first ask filled in; a kept chat opened again goes on, and what
// is added is kept with it; a kept chat can be saved as a record later; New chat asks first. ----

const words = "m-0 text-sm";
const meta = "m-0 text-xs text-text-2";
const field = "rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm font-normal text-text";

/** Save's first question: as chat, or as record. A chat kept already is offered only as record. */
export function ChatSaveChoose({ kept, onChat, onRecord, onBack }: { kept: boolean; onChat: () => void; onRecord: () => void; onBack: () => void }) {
  return (
    <div data-chat-save-choose="" className="grid gap-3">
      <p className={cx(words, "font-label")}>{CHAT_WORDS.saveWhat}</p>
      <p className={meta}><Sentences words={kept ? CHAT_WORDS.saveHowKept : CHAT_WORDS.saveHow} /></p>
      <div className="flex flex-wrap gap-2">
        {kept ? null : (
          <Button tone="primary" data-chat-save-as="chat" onClick={onChat}>
            {CHAT_WORDS.asChat}
          </Button>
        )}
        <Button tone={kept ? "primary" : "quiet"} data-chat-save-as="record" onClick={onRecord}>
          {CHAT_WORDS.asRecord}
        </Button>
        <Button tone="quiet" data-chat-save-back="" onClick={onBack}>
          {CHAT_WORDS.back}
        </Button>
      </div>
    </div>
  );
}

/** As chat: one field, its name, with the first ask filled in. Nate's answer on save-kept-name. */
export function ChatSaveAsChat({ lines, onSave, onBack }: { lines: readonly ChatLine[]; onSave: (name: string) => void; onBack: () => void }) {
  const id = useId();
  const [name, setName] = useState(() => firstAsk(lines));
  const [why, setWhy] = useState<string | null>(null);
  return (
    <form
      data-chat-save-chat=""
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return setWhy(CHAT_WORDS.nameNeeded);
        onSave(name.trim());
      }}
      className="grid gap-3"
    >
      <label htmlFor={id} className="grid gap-1 text-xs font-label text-text-2">
        {CHAT_WORDS.nameLabel}
        <input id={id} data-chat-save-name="" value={name} onChange={(e) => setName(e.target.value)} className={field} />
      </label>
      {why ? (
        <p role="status" className="m-0 text-xs text-attn">
          {why}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" tone="primary" data-chat-save-keep="">
          {CHAT_WORDS.keep}
        </Button>
        <Button tone="quiet" onClick={onBack}>
          {CHAT_WORDS.back}
        </Button>
      </div>
    </form>
  );
}

/**
 * As record: all of it, shown before anything is written, and where it goes. Row S7e, his answers of Dec 7: the anchor is
 * the tray's items; with nothing in the tray, the records the agent read or changed in that chat, and he ticks which;
 * with none, it says so and he adds one to the tray. He may pick nobody, and then the thread is his alone. It goes one way.
 */
export function ChatSaveAsRecord({
  t,
  agent,
  lines,
  tray,
  people,
  onSaved,
  onBack,
}: {
  t: Talk;
  agent: string;
  lines: readonly ChatLine[];
  tray: readonly Ref[];
  people: readonly Person[];
  onSaved: (thread: Ref) => void;
  onBack: () => void;
}) {
  const id = useId();
  const [threadId] = useState(t.newId);
  const [title, setTitle] = useState(() => firstAsk(lines));
  const read = chatRecords(lines);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const keyOfRef = (r: Ref) => `${r.app}/${r.type}/${r.id}`;
  const about = tray.length ? [...tray] : read.filter((r) => ticked.includes(keyOfRef(r)));
  const others = people.filter((p) => p.id !== t.me.id);
  const save = async () => {
    const named = title.trim();
    const missing = !named ? CHAT_WORDS.nameNeeded : !tray.length && !read.length ? CHAT_WORDS.noRecords : !about.length ? CHAT_WORDS.recordNeeded : null;
    if (missing) return setWhy(missing);
    setBusy(true);
    const on = { app: about[0]?.app ?? "wx", type: "thread", id: threadId };
    const refused = await t.post(on, {
      do: "record",
      thread: { id: threadId, title: named, about, people: others.filter((p) => picked.includes(p.id)) },
      agent,
      lines: lines.map((l) => ({ id: l.id, who: l.who, words: lineWords(l), at: l.at })),
    });
    setBusy(false);
    if (refused) return setWhy(refused);
    onSaved({ ...on, label: named });
  };
  return (
    <form
      data-chat-save-record=""
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="grid gap-3"
    >
      <label htmlFor={`${id}-title`} className="grid gap-1 text-xs font-label text-text-2">
        {CHAT_WORDS.titleLabel}
        <input id={`${id}-title`} data-chat-save-title="" value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
      </label>
      <section aria-label={CHAT_WORDS.where} data-chat-save-where="" className="grid gap-1">
        <p className="m-0 text-xs font-label text-text-2">{CHAT_WORDS.where}</p>
        {tray.length ? (
          <p data-chat-save-tray="" className={words}>
            {CHAT_WORDS.onTray} {tray.map((r) => r.label).join(", ")}
          </p>
        ) : read.length ? (
          <fieldset className="m-0 grid gap-1 border-0 p-0">
            <legend className={cx(meta, "mb-1 p-0")}>{CHAT_WORDS.pickRecords}</legend>
            {read.map((r) => (
              <label key={keyOfRef(r)} className="flex items-center gap-2 text-sm">
                <input type="checkbox" data-chat-save-record-ref={r.id} checked={ticked.includes(keyOfRef(r))} onChange={(e) => setTicked((s) => (e.target.checked ? [...s, keyOfRef(r)] : s.filter((k) => k !== keyOfRef(r))))} />
                {r.label}
              </label>
            ))}
          </fieldset>
        ) : (
          <p data-chat-save-none="" className={cx(words, "text-attn")}>
            <Sentences words={CHAT_WORDS.noRecords} />
          </p>
        )}
      </section>
      <fieldset className="m-0 grid gap-1 border-0 p-0">
        <legend className="mb-1 p-0 text-xs font-label text-text-2">{CHAT_WORDS.who}</legend>
        {others.map((p) => (
          <label key={p.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" data-chat-save-person={p.id} checked={picked.includes(p.id)} onChange={(e) => setPicked((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} />
            {p.name}
          </label>
        ))}
        <p className={meta}>{CHAT_WORDS.nobody}</p>
      </fieldset>
      <section aria-label={CHAT_WORDS.written} data-chat-save-written="" className="grid gap-1">
        <p className="m-0 text-xs font-label text-text-2">{CHAT_WORDS.written}</p>
        <ol className="m-0 grid list-none gap-1 p-0 text-sm">
          {lines.map((l) => (
            <li key={l.id} data-chat-save-line={l.who} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-px rounded-sm bg-bg-2 px-2 py-1 wrap-anywhere">
              <span className="text-xs text-text-2">{l.who === "you" ? CHAT_WORDS.you : (l.by ?? agent)}</span>
              <Spoken who={l.who} words={lineWords(l)} />
            </li>
          ))}
        </ol>
      </section>
      <p className={meta}>{CHAT_WORDS.oneWay}</p>
      {why ? (
        <p role="status" data-chat-save-why="" className="m-0 text-xs text-attn">
          {why}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" tone="primary" data-chat-save-go="" disabled={busy || (!tray.length && !read.length)}>
          {CHAT_WORDS.saveRecord}
        </Button>
        <Button tone="quiet" onClick={onBack}>
          {CHAT_WORDS.back}
        </Button>
      </div>
    </form>
  );
}

/** New chat, or a kept chat opened, while this one is not saved. Nate's words, Dec 7: "Starting a new chat asks me to save or clear the one that is there." */
export function ChatSaveFirst({ onChat, onRecord, onClear, onBack }: { onChat: () => void; onRecord: () => void; onClear: () => void; onBack: () => void }) {
  return (
    <div data-chat-save-first="" className="grid gap-3">
      <p className={cx(words, "font-label")}><Sentences words={CHAT_WORDS.first} /></p>
      <div className="wx-hang flex flex-wrap gap-2">
        <Button tone="quiet" data-chat-first="chat" onClick={onChat}>
          {CHAT_WORDS.keep}
        </Button>
        <Button tone="quiet" data-chat-first="record" onClick={onRecord}>
          {CHAT_WORDS.saveRecord}
        </Button>
        <Button tone="quiet" data-chat-first="clear" onClick={onClear}>
          {CHAT_WORDS.clear}
        </Button>
        <Button tone="quiet" data-chat-first="back" onClick={onBack}>
          {CHAT_WORDS.back}
        </Button>
      </div>
    </div>
  );
}

/**
 * The kept chats, on the side pane's Kept tab. Row S7e: his alone. Each opens as the chat again, can be saved as a record,
 * and is removed only after he says so, since nothing brings it back.
 */
export function KeptChats({ chats, when, onOpen, onRecord, onRemove }: { chats: readonly KeptChat[]; when: (at: string) => string; onOpen: (c: KeptChat) => void; onRecord: (c: KeptChat) => void; onRemove: (c: KeptChat) => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  if (!chats.length) return null;
  return (
    <section aria-label={CHAT_WORDS.keptChats} data-kept-chats="" className="grid gap-1">
      <h3 className="m-0 text-xs font-label text-text-2">{CHAT_WORDS.keptChats}</h3>
      <ul className="m-0 grid list-none gap-px p-0">
        {chats.map((c) => (
          <li key={c.id} data-kept-chat={c.id} className="grid gap-1 border-b border-border py-2 last:border-b-0">
            <button type="button" data-kept-chat-open="" onClick={() => onOpen(c)} className="wx-btn grid w-full gap-px text-left hover:bg-bg-2">
              <span className="text-sm wrap-anywhere">{c.name}</span>
              <span className="text-xs text-text-2">{CHAT_WORDS.keptChat(when(c.at), c.lines.length)}</span>
            </button>
            {asking === c.id ? (
              <div data-kept-chat-remove-ask="" className="grid gap-1">
                <p className={meta}>{CHAT_WORDS.removeAsk(c.lines.length)}</p>
                <div className="wx-hang flex flex-wrap gap-2">
                  <Button tone="quiet" data-kept-chat-remove-yes="" onClick={() => onRemove(c)}>
                    {CHAT_WORDS.remove}
                  </Button>
                  <Button tone="quiet" onClick={() => setAsking(null)}>
                    {CHAT_WORDS.keepIt}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="wx-hang flex flex-wrap gap-2">
                <Button tone="quiet" data-kept-chat-record="" onClick={() => onRecord(c)}>
                  {CHAT_WORDS.saveRecord}
                </Button>
                <Button tone="quiet" data-kept-chat-remove="" onClick={() => setAsking(c.id)}>
                  {CHAT_WORDS.remove}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
