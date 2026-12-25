import type { Person, Proposal, Ref } from "@wxbase/contracts";
import { Button, cx } from "@wxbase/ui";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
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
 */
export type ChatLine = { id: string; who: "you" | "agent"; words: string; at: string; proposal?: Proposal; refs?: Ref[] };

/** A chat saved as a chat, step 1.42: on the side pane's Kept tab, for this person alone, on this device. */
export type KeptChat = { id: string; name: string; at: string; lines: ChatLine[] };

/**
 * The chat as it stands. One chat, row S7e: one waits unsaved at a time. `kept` names the kept chat it is, when it was
 * saved as a chat or opened from the Kept tab. Nate's answer on save-kept-reopen: what is added to it is kept with it.
 */
export type ChatState = { open: boolean; size: ChatSize; last: ChatSize; lastStage: "split" | "full"; lines: ChatLine[]; kept: { id: string; name: string } | null };

export type ChatEvent =
  | { type: "open" }
  | { type: "size"; size: ChatSize }
  | { type: "down" }
  | { type: "swap" }
  | { type: "close" }
  | { type: "clear" }
  | { type: "line"; line: ChatLine }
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
});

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
      return { ...s, open: false, lines: [], kept: null };
    case "line":
      return { ...s, lines: [...s.lines, e.line] };
    case "keep":
      return { ...s, kept: { id: e.id, name: e.name } };
    case "load":
      return { ...at(s, s.last), lines: e.chat.lines, kept: { id: e.chat.id, name: e.chat.name } };
    case "new":
      return { ...s, lines: [], kept: null };
  }
}

/** A closed chat with lines in it waits at the dock, until it is saved or cleared. Row A1, Nate's answer on a1-wait-words. */
export const chatWaits = (s: ChatState) => !s.open && s.lines.length > 0 && !s.kept;

/** Whether starting another, or opening a kept one, has to ask first: this one has lines and is not saved. Row S7e. */
export const chatUnsaved = (s: ChatState) => s.lines.length > 0 && !s.kept;

/** A chat's first ask, as the name or title it starts with. Nate's answer on save-kept-name. */
export const firstAsk = (lines: readonly ChatLine[]) => {
  const w = (lines.find((l) => l.who === "you")?.words ?? "").replace(/\s+/g, " ").trim();
  return w.length > 80 ? `${w.slice(0, 79).trimEnd()}…` : w;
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

const reloadKeyOf = (user: string) => `wx.chat-open.${user}`;
/**
 * Row S8, Nate's words on Dec 7: "A reload with an unsaved chat: at step 2.3, with the rest. Until then a reload drops
 * it, and the dock says so in words." A mark for this tab, while a chat holds lines, so the page after a reload can say
 * what was dropped. Words typed and not sent are in the ask box, kept as row S7a keeps them.
 */
export function chatReloadMark(store: KeyStore) {
  return {
    set: (user: string, holds: boolean) => (holds ? store.setItem(reloadKeyOf(user), "1") : store.removeItem(reloadKeyOf(user))),
    /** Whether a chat was dropped by a reload. It reads the mark once and takes it away. */
    take(user: string): boolean {
      const was = store.getItem(reloadKeyOf(user)) === "1";
      store.removeItem(reloadKeyOf(user));
      return was;
    },
  };
}

/** The dock's chat words, in one place. */
export const CHAT_WORDS = {
  toggle: "Chat",
  title: (agent: string) => `Chat with ${agent}`,
  empty: (agent: string) => `Ask ${agent} anything about this app. Each line says who said it. Esc makes it smaller.`,
  /** A phone has one size of chat and no Esc key, so its words say neither. */
  emptyPhone: (agent: string) => `Ask ${agent} anything about this app. Each line says who said it.`,
  waits: "A chat waits.",
  dropped: "A reload ended the chat. Words you had not sent are still in the box.",
  sizes: { side: "Side pane", split: "Split", full: "Full" } satisfies Record<ChatSize, string>,
  close: "Close the chat",
  /** The field at a phone's chat's foot, Nate's pick on phone-chat-layer. */
  field: "Write to the chat, or hold the mic",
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
export function ChatWaits({ onOpen, onSave, onClear }: { onOpen: () => void; onSave?: () => void; onClear: () => void }) {
  const button = "wx-btn rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-1 text-text hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)]";
  return (
    <span data-chat-waits="">
      {`${CHAT_WORDS.waits} `}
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

/** Row S8: the dock says a reload dropped the chat. */
export function ChatDropped() {
  return <span data-chat-dropped="">{`${CHAT_WORDS.dropped} `}</span>;
}

export type ChatPanelProps = {
  state: ChatState;
  agent: string;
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
export function ChatPanel({ state, agent, words, onEvent, proposal, phone, onSave, onNew, over, capped }: ChatPanelProps) {
  const esc = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    onEvent({ type: "down" });
  };
  const sizes = chatSizesOffered(state.size, phone);
  const title = chatTitle(agent, words);
  // Step 1.101, row S12: the chat follows its newest line, as a channel does. A person who scrolled back to read stays
  // there, until they say something. A line taller than its room shows from its top.
  const list = useRef<HTMLOListElement>(null);
  const tall = useRef(0);
  const newest = state.lines.at(-1);
  const covered = !!over;
  useEffect(() => {
    const ol = list.current;
    const was = tall.current;
    tall.current = ol?.scrollHeight ?? 0;
    if (!ol || !newest) return;
    if (newest.who === "you" || ol.scrollTop + ol.clientHeight >= was - AT_END_PX) ol.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [newest, covered]);
  return (
    <section aria-label={title} data-chat="" data-chat-size={state.size} onKeyDown={esc} className={cx("grid gap-2", capped ? "" : "min-h-0 grid-rows-[auto_minmax(0,1fr)]")}>
      <div className="flex min-w-0 flex-wrap items-center gap-1">
        <h2 className="m-0 mr-auto grid text-sm font-label">
          {title}
          {state.kept ? (
            <span data-chat-kept-as="" className="text-xs font-normal text-text-2 wrap-anywhere">
              {CHAT_WORDS.keptAs(state.kept.name)}
            </span>
          ) : null}
        </h2>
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
            <li key={l.id} data-chat-line={l.who} className={cx("grid gap-1 rounded-sm px-3 py-2 wrap-anywhere", l.who === "you" ? "bg-bg-2" : "")}>
              <span className="text-xs text-text-2">{l.who === "you" ? CHAT_WORDS.you : agent}</span>
              <span><Sentences words={l.words} /></span>
              {l.proposal && proposal ? proposal(l.proposal) : null}
            </li>
          ))
        ) : (
          <li className="text-text-2"><Sentences words={chatPrompt(agent, words, phone)} /></li>
        )}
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
      lines: lines.map((l) => ({ id: l.id, who: l.who, words: l.words, at: l.at })),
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
            <li key={l.id} data-chat-save-line={l.who} className="grid gap-px rounded-sm bg-bg-2 px-2 py-1 wrap-anywhere">
              <span className="text-xs text-text-2">{l.who === "you" ? CHAT_WORDS.you : agent}</span>
              <span><Sentences words={l.words} /></span>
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
