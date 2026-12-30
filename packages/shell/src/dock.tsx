import type { Context, Ref } from "@wxbase/contracts";
import { Button, cx, Icon } from "@wxbase/ui";
import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { askSheet, useAskSheet } from "./ask-sheet";
import { showKeys } from "./keys";
import { CHAT_WORDS, ChatToggle, type Cut, cutWords } from "./chat";
import { firstLine, lastWords, type LiveWords, useSoFar } from "./live";
import { NO_ONE, submitOf, useNoAgent, useNoOne } from "./no-one";
import { NoteSpot } from "./notes";
import { usePhone } from "./phone";
import { ASK_WORDS } from "./unsent";
import { Sentences } from "./sentences";
import { type Speech, useSpeech } from "./speech";

// The dock. Step 1.8. The tray of chips and the ask box, always in the same place, in every layout. Row A1.

type Chip = { key: string; label: string; scope: boolean; ref?: Ref };

/**
 * A scope's name inside a sentence: "Every item" reads "every item" after "Ask about". A name stays as it is, like
 * Orders, spring.
 */
const inSentence = (name: string) => (/^(The|This|Every) /.test(name) ? `${name.charAt(0).toLowerCase()}${name.slice(1)}` : name);

/** Every piece of the context as a chip: the scope, the selection, and the attachments. Row A15. */
export const chipsOf = (c: Context): Chip[] => [
  ...c.scope.map((r) => ({ key: `scope:${r.app}/${r.type}/${r.id}`, label: r.label, scope: true, ref: r })),
  ...c.selection.map((r) => ({ key: `pick:${r.app}/${r.type}/${r.id}`, label: r.label, scope: false, ref: r })),
  ...c.attachments.map((a) => ({ key: `file:${a.id}`, label: a.name, scope: false })),
];

/** The context with one chip taken away. Row A15: removing a chip removes it from the next ask. */
export function withoutChip(c: Context, key: string): Context {
  const k = (kind: string) => (r: { app: string; type: string; id: string }) => `${kind}:${r.app}/${r.type}/${r.id}` !== key;
  return { ...c, scope: c.scope.filter(k("scope")), selection: c.selection.filter(k("pick")), attachments: c.attachments.filter((a) => `file:${a.id}` !== key) };
}

export type TrayProps = {
  context: Context;
  onChange: (next: Context) => void;
  /**
   * Row A15, Nate's answer on Dec 5: "Yes. Start a thread takes the tray's records, and you pick the people". Offered
   * while the tray holds a record a person picked.
   */
  start?: ((records: Ref[]) => void) | undefined;
};

/**
 * The tray: what the agent is looking at, as chips. Row A15: "I can always see what the agent is looking at, and take any
 * of it away." Step 1.29: on a phone it lives in the ask sheet, every chip with its x, and Start a thread with it.
 */
export function Tray({ context, onChange, start, inSheet = false }: TrayProps & { inSheet?: boolean }) {
  const phone = usePhone();
  const none = useNoAgent();
  const chips = chipsOf(context);
  if (phone && !inSheet) return null;
  return (
    <ul aria-label={none ? "The tray" : "What the agent is looking at"} data-tray="" className="m-0 flex min-w-0 list-none flex-wrap gap-2 p-0">
      {chips.map((c) => (
        // Row S23: right click on a chip offers its one button, by the tray's own words. Step 1.30, Nate's note on
        // ask-sheet-rows: "Cut a chip's name with three dots so the chip and its x fit."
        <li key={c.key} data-chip={c.scope ? "scope" : "pick"} data-menu-target={c.label} className={cx("relative flex max-w-full min-w-0 items-center gap-1 rounded-full border bg-surface py-px pr-1 pl-3 text-sm", c.scope ? "border-dashed border-border-2 text-text-2" : "border-border-2 text-text")}>
          <span className="min-w-0 truncate">{c.label}</span>
          {/* Row S28: a chip's record, so a note on it shows here and right click can add one. The scope chip names the
              place's scope, not a record, so it takes no note. */}
          {c.ref && !c.scope ? <NoteSpot of={c.ref} /> : null}
          <button type="button" aria-label={`Take ${c.label} away`} data-menu-item="Take out of the tray" onClick={() => onChange(withoutChip(context, c.key))} className="wx-btn grid size-5 shrink-0 place-items-center rounded-full font-num text-text-2 hover:text-text">
            ×
          </button>
        </li>
      ))}
      {start && context.selection.length ? (
        <li>
          <Button
            tone="quiet"
            data-start-thread-open=""
            onClick={() => {
              // In the sheet, the new thread's float takes its place.
              if (inSheet) askSheet.hide();
              start([...context.selection]);
            }}
          >
            Start a thread
          </Button>
        </li>
      ) : null}
    </ul>
  );
}

/** Step 2.25: a box offers the mic only where it can hear. It did beside a mic that could not. */
const canTalk = (s: Speech): boolean => s.supported && !s.cannot;
const askWords = (s: Speech, closed = false): string => (closed ? NO_ONE : canTalk(s) ? "Ask, or hold the mic and talk" : "Ask for something");

/** Hold to talk, row A8. Step 1.29: on a phone, the bottom row's mic opens the ask sheet as it starts. */
function Mic({ speech, opens = false, big = false }: { speech: Speech; opens?: boolean; big?: boolean }) {
  const { supported, listening, open, cannot, start, stop } = speech;
  // Step 2.25: filled only while it hears. It was filled from the press, so a person began to talk to a mic not yet open.
  const hears = listening && open && !cannot;
  // Step 2.50: where nothing can answer, a hold that would fill the ask box says so. One that fills another field still talks into it.
  const noOne = useNoOne();
  const begin = (at: Element) => {
    const into = opens ? "ask" : undefined;
    if (noOne && speech.landsInAsk(into)) return noOne.tell(at);
    if (opens) askSheet.show();
    start(into);
  };
  const holdKey = (e: KeyboardEvent<HTMLButtonElement>, down: boolean) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (down && !e.repeat) begin(e.currentTarget);
    if (!down) stop();
  };
  return (
    <button
      type="button"
      data-mic=""
      aria-label={!supported ? "Talking is not available in this browser" : cannot ? "Talking does not work here" : "Hold to talk"}
      aria-pressed={listening}
      disabled={!supported}
      // Release 0.11.0: the computer's own voice typing writes where the cursor is, so the press leaves it in the box.
      onMouseDown={(e) => speech.writes && e.preventDefault()}
      onPointerDown={(e) => {
        // Keep hearing the release even if the finger slides off the button.
        if (e.currentTarget.hasPointerCapture(e.pointerId) === false) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // A pointer the browser does not know cannot be captured. Talking still works.
          }
        }
        begin(e.currentTarget);
      }}
      onPointerUp={() => stop()}
      onPointerCancel={() => stop()}
      onKeyDown={(e) => holdKey(e, true)}
      onKeyUp={(e) => holdKey(e, false)}
      // Step 1.101: one ink at a time. With both on, the quiet one won, and a mic that hears was gray on the accent.
      className={cx("wx-btn grid shrink-0 place-items-center rounded-full border disabled:opacity-50", big ? "size-7" : "size-6", hears ? "border-accent bg-accent text-on-accent" : listening ? "border-text text-text" : "border-border-2 text-text-2")}
    >
      <Icon name={cannot || !supported ? "mic-off" : "mic"} />
    </button>
  );
}

/** The line that says what talking or the last ask came to. It takes no room until it has something to say. */
function StatusLine({ speech, refused, children }: { speech: Speech; refused: string | null; children?: ReactNode }) {
  const { listening, open, words, error } = speech;
  // Step 2.25: "Listening." waits until the mic is open. With an error up, talking is known not to work here, so it says neither.
  const hearing = listening && !error ? (open ? `Listening. ${words}` : "Opening the mic.") : null;
  return (
    <>
      {/* Step 2.25: why nothing was heard, on a line of its own. It was in the small gray line below, where he saw only a flash
          before it, and it took the place of what stood there, a Stop too. */}
      {error ? (
        <p role="alert" data-speech-error="" className="m-0 text-sm text-attn">
          <Sentences words={error} />
        </p>
      ) : null}
      <p className={cx("m-0 max-w-full min-w-0 grow text-xs max-desk:[&:empty]:hidden", refused && !hearing ? "text-attn" : "text-text-2")} aria-live="polite" data-speech-status="">
        {hearing ?? (refused ? <span data-ask-refused="">{refused}</span> : children)}
      </p>
    </>
  );
}

export type AskBoxProps = {
  value: string;
  onChange: (v: string) => void;
  onAsk: (text: string) => void;
  refused?: string | null;
  /**
   * What the agent is looking at, by name, like Orders, spring. Nate's Dec 7 handoff: on a phone the box's words name
   * what it is about. The planning room's lean, asked as a15-phone.
   */
  about?: string | undefined;
  /** Step 1.29: the tray, for a phone's ask sheet, where every chip shows while a person writes. */
  tray?: TrayProps | undefined;
  /** Step 1.32: a line the app adds under the box, like that no agent is plugged in, row J10. */
  note?: string | undefined;
  /**
   * Step 1.34, row A1, Nate's answer on port-while-working: "It waits until the last one ends, and there is a Stop".
   * Given while the agent works on an ask: the line says so, with Stop.
   */
  onStop?: (() => void) | undefined;
  /** Step 2.23, row A1: a fired ask that is being answered. Its newest words show on the line as they come. */
  live?: { live: LiveWords; turn: string } | undefined;
  /** Step 2.23: an answer the line has no room for, or one that did not reach its end. Its first line shows, and a press opens it. */
  answer?: DockAnswer | undefined;
  /** Release 0.11.0, row A10: in the desktop window, who answers, and a press that opens the window's own menu of it. */
  who?: Who | undefined;
  /** Step 1.35, row A1: the toggle for the chat, beside Ask. */
  chat?: { open: boolean; onToggle: () => void } | undefined;
  /** Step 1.35: what the app says on the box's line, before its own words, like a chat that waits or a draft that is ready. */
  aside?: ReactNode;
  /**
   * Step 1.35: the line in plain words, for a phone. There the bottom row is always one line, row A15, and Ask closes the
   * sheet, step 1.29. So the box's own words show the line until the person types, like A draft is ready.
   */
  line?: string | undefined;
  /**
   * Step 2.32, rows A1 and A15: nothing here can answer an ask. The box says so where its words would be, on a phone too, and Ask is a
   * plain button. Words can still be typed: they are kept, row S7a, and an agent may be plugged in later.
   */
  closed?: boolean | undefined;
  /** Step 2.23: the chat came back by itself, after a reload, so on a phone its field takes no focus and raises no keyboard. */
  quiet?: boolean | undefined;
  /** Step 1.35, row A1: Esc in the box steps the chat down one size, while it is open. */
  onEscape?: (() => void) | undefined;
};

export type Who = { says: string; onChoose: () => void };
/** Row A10: who answers, before each ask. The menu is the window's, in a layer over the page, so no page can pick. */
const WhoAnswers = ({ says, onChoose }: Who) => (
  <Button data-ask-who="" aria-haspopup="menu" aria-label={`Who answers: ${says}`} onClick={onChoose} className="min-w-0 shrink-0 max-desk:justify-self-start">
    <span className="truncate">{says}</span>
  </Button>
);

/** Row A1: while the agent works, the line says so, with the Stop. */
function Working({ onStop }: { onStop: () => void }) {
  return (
    <span data-ask-working="" className="shrink-0">
      {"Working. "}
      <button type="button" data-ask-stop="" onClick={onStop} className="wx-btn rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-1 text-text hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)]">
        Stop
      </button>{" "}
    </span>
  );
}

export type DockAnswer = { words: string; cut?: Cut | undefined; why?: string | undefined; onRead: () => void; onAgain?: () => void };
const LINE_BUTTON = "wx-btn shrink-0 max-desk:px-2 max-desk:py-1 rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-1 text-text hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)]";

/** The newest words of an answer, at the end of one line. A screen reader hears the answer once, when it is whole. */
function NewestWords({ live, turn }: { live: LiveWords; turn: string }) {
  const words = lastWords(useSoFar(live, turn));
  return words ? (
    <span data-ask-arriving="" aria-hidden="true" className="flex min-w-0 flex-1 justify-end overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,transparent,var(--wx-fade-ink)_calc(var(--wx-one-letter)*2))]">
      <span className="min-w-full shrink-0 pl-[var(--wx-one-letter)]">{words}</span>
    </span>
  ) : null;
}

/**
 * An answer that waits in the chat. One that is whole shows how it starts, and a press reads all of it. One that did not reach its end
 * says so, and a press reads what came. On a phone it is a few words and its buttons, in one run.
 */
function Answer({ words, cut, why, onRead, onAgain }: DockAnswer) {
  const phone = usePhone();
  const first = firstLine(words, phone ? 80 : 240);
  return (
    <span data-ask-answer="" className="flex min-w-0 items-baseline gap-2 max-desk:block max-desk:[&>*]:mr-2">
      {cut ? <span className="min-w-0"><Sentences words={cutWords({ words, cut, why })} /></span> : first ? <span className="min-w-0 truncate text-text max-desk:whitespace-normal">{first}</span> : null}
      {first ? (
        <button type="button" data-ask-read="" onClick={onRead} className={LINE_BUTTON}>
          {cut ? CHAT_WORDS.readCame : CHAT_WORDS.readAll}
        </button>
      ) : null}
      {onAgain ? (
        <button type="button" data-ask-again="" onClick={onAgain} className={LINE_BUTTON}>
          {CHAT_WORDS.again}
        </button>
      ) : null}
    </span>
  );
}

/**
 * The ask box. Type or talk. Nothing sends until Enter. Ctrl / jumps here. Row A1, in every layout.
 * Hold the mic to talk, row A8. The words land here, or in the last text field you were in.
 * Row A1, Nate's answer on refused-ask, Dec 6: "On the ask box's line, not in the pane. The pane keeps the last work as
 * it was". `refused` is why an ask could not be done. It shows on the box's line, the words stay in the box to fix, and
 * the page clears it once the person types again.
 */
export function AskBox(props: AskBoxProps) {
  const { value, onChange, onAsk, refused = null } = props;
  const phone = usePhone();
  const speech = useSpeech();
  const noOne = useNoOne();

  useEffect(() => {
    const jump = (e: globalThis.KeyboardEvent) => {
      if (e.ctrlKey && e.key === "/") {
        e.preventDefault();
        document.querySelector<HTMLInputElement>("[data-ask-box] input")?.focus();
      }
    };
    document.addEventListener("keydown", jump);
    return () => document.removeEventListener("keydown", jump);
  }, []);

  if (phone && props.chat?.open) return <PhoneChatFoot value={value} onChange={onChange} onAsk={onAsk} refused={refused} tray={props.tray} who={props.who} note={props.note} onStop={props.onStop} chat={props.chat} aside={props.aside} speech={speech} onEscape={props.onEscape} quiet={props.quiet} />;
  if (phone) return <PhoneAsk {...props} speech={speech} />;

  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (noOne) return noOne.tell(submitOf(e.currentTarget));
    if (value.trim()) onAsk(value.trim());
  };
  return (
    <form data-ask-box="" onSubmit={send} className="grid grid-cols-[minmax(0,1fr)] gap-1" autoComplete="off">
      <div className="flex items-center gap-2">
        <Mic speech={speech} />
        {props.who ? <WhoAnswers {...props.who} /> : null}
        <input
          ref={(el) => speech.setAskField(el)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Escape" || !props.onEscape) return;
            e.preventDefault();
            props.onEscape();
          }}
          aria-label="Ask or direct the work"
          data-wx-words={ASK_WORDS}
          placeholder={askWords(speech, props.closed)}
          className="min-w-0 flex-1 rounded-sm border border-border-2 bg-surface px-3 py-1 text-text"
        />
        {props.chat ? <ChatToggle open={props.chat.open} onToggle={props.chat.onToggle} /> : null}
        <Button type="submit" tone={props.closed ? "plain" : "primary"}>
          Ask
        </Button>
      </div>
      {/* Step 2.25: one row, so a line of words that comes or goes doesn't move the box out from under the pointer. */}
      <div className="flex flex-wrap items-baseline gap-x-3">
      <StatusLine speech={speech} refused={refused}>
        <span className={cx(props.live || props.answer ? "flex min-w-0 items-baseline gap-2" : "")}>
          {props.onStop ? <Working onStop={props.onStop} /> : null}
          {props.live ? <NewestWords {...props.live} /> : null}
          {props.answer ? <Answer {...props.answer} /> : null}
          {props.aside}
          {props.note ? <span data-ask-note="">{`${props.note} `}</span> : null}
          <button type="button" data-show-keys="" onClick={showKeys} aria-keyshortcuts="?" className="wx-btn shrink-0 rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-1 text-text-2 hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)] hover:text-text">
            Show every key
          </button>
        </span>
      </StatusLine>
      </div>
    </form>
  );
}

/**
 * Step 1.29, a phone's ask box. Nate's answer on phone-ask-box, Dec 7: "Build it as sketched." The bottom row is always
 * one line: the box is a button that names the scope and counts what was picked, with the mic beside it. A press opens
 * the sheet: every chip and its x, Start a thread, a field that grows with the words, the mic, and Ask. Holding the
 * mic in the bottom row opens the sheet, and the words land in its field.
 */
function PhoneAsk({ value, onChange, onAsk, refused = null, about, tray, who, note, onStop, live, answer, chat, aside, line, closed, speech }: AskBoxProps & { speech: Speech }) {
  const open = useAskSheet();
  const picked = tray ? tray.context.selection.length + tray.context.attachments.length : 0;
  const words = value.trim();
  const label = words || line || (about && !closed ? `Ask about ${inSentence(about)}` : askWords(speech, closed));
  // A refused ask shows its reason where the words are, so the sheet opens again with them.
  useEffect(() => {
    if (refused) askSheet.show();
  }, [refused]);
  return (
    <div data-ask-box="" className="relative flex h-[calc(var(--wx-space-6)+var(--wx-space-2))] min-w-0 flex-1 items-center gap-1 rounded-sm border border-border-2 bg-surface pr-1 pl-3">
      {/* Nate's pick on phone-chat-layer, Dec 8: one field at a time. While the sheet is open, this box's words and mic
          step away under a plain cover. The box keeps its place, so the corners do not move, and the mic's hold that
          opened the sheet still hears its release. */}
      {open ? <span data-ask-covered="" aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 rounded-sm bg-bg" /> : null}
      <button type="button" data-ask-open="" aria-haspopup="dialog" aria-expanded={open} onClick={() => askSheet.show()} className={cx("wx-btn flex min-w-0 flex-1 items-baseline text-left text-sm whitespace-nowrap", words ? "text-text" : "text-text-2")}>
        {/* Step 2.23: while a fired ask is answered, the answer. The words that were asked are still in the sheet. */}
        {live ? (
          <span className="flex min-w-0 flex-1 gap-1 pr-2" data-ask-line="">
            Working.
            <NewestWords {...live} />
          </span>
        ) : (
          <span className="min-w-0 truncate" data-ask-line={!words && line ? "" : undefined}>
            {label}
          </span>
        )}
        {/* Step 1.30, Nate's note on ask-box-words: "Show the count as a short mark, like +1, whole and never cut, read
            aloud as "and 1 more in the tray"." The words before it are cut only as far as they must be. */}
        {picked ? (
          <>
            <span aria-hidden="true" data-ask-count="" className="ml-1 shrink-0 rounded-full bg-[color-mix(in_srgb,currentColor_10%,transparent)] px-1 font-num text-xs text-text-2">{`+${picked}`}</span>
            <span className="sr-only">{` and ${picked} more in the tray`}</span>
          </>
        ) : null}
      </button>
      <Mic speech={speech} opens />
      {open ? <AskSheet value={value} onChange={onChange} onAsk={onAsk} refused={refused} tray={tray} who={who} note={note} onStop={onStop} live={live} answer={answer} chat={chat} aside={aside} closed={closed} speech={speech} /> : null}
    </div>
  );
}

type AskFieldsProps = { value: string; onChange: (v: string) => void; onAsk: (text: string) => void; refused: string | null; tray?: TrayProps | undefined; who?: Who | undefined; note?: string | undefined; onStop?: (() => void) | undefined; live?: AskBoxProps["live"]; answer?: AskBoxProps["answer"]; chat?: AskBoxProps["chat"]; aside?: ReactNode; closed?: boolean | undefined; speech: Speech };

/**
 * What a phone writes an ask in: every chip, the line, the mic, a field that grows with the words, and Ask. Step 1.29's
 * sheet holds it, and so does a phone's chat, at its foot. One set of fields, never two at once.
 */
function AskFields({ value, onChange, onAsk, refused, tray, who, note, onStop, live, answer, chat, aside, closed, speech, inChat = false, onSent, onEscape, quiet }: AskFieldsProps & { inChat?: boolean; quiet?: boolean | undefined; onSent?: () => void; onEscape?: (() => void) | undefined }) {
  const field = useRef<HTMLTextAreaElement | null>(null);
  const noOne = useNoOne();
  // It takes focus as it opens, for words typed. Opened by the mic held, it leaves focus on the mic, which must hear its
  // own release: the words come here when the hold ends, and the field takes focus then.
  const [openedListening] = useState(() => speech.listening || !!quiet);
  useEffect(() => {
    if (!openedListening) field.current?.focus({ preventScroll: true });
  }, [openedListening]);
  // The field grows with the words, up to its cap, then scrolls. Its height counts its border, which the words' height
  // leaves out, so one line of words is one line tall.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [value]);
  // In the chat, the page's Ask on a card comes here: the chat's field is the one place a phone writes while it is open.
  const sheetAsked = useAskSheet();
  useEffect(() => {
    if (!inChat || !sheetAsked) return;
    askSheet.hide();
    field.current?.focus({ preventScroll: true });
  }, [inChat, sheetAsked]);
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (noOne) return noOne.tell(submitOf(e.currentTarget));
    if (!value.trim()) return;
    onAsk(value.trim());
    onSent?.();
  };
  return (
    <>
      {tray ? <Tray {...tray} inSheet /> : null}
      {who ? <WhoAnswers {...who} /> : null}
      <StatusLine speech={speech} refused={refused}>
        {onStop || live ? (
          <span className="flex min-w-0 items-baseline gap-1">
            {onStop ? <Working onStop={onStop} /> : null}
            {live ? <NewestWords {...live} /> : null}
          </span>
        ) : null}
        {answer ? <Answer {...answer} /> : null}
        {aside}
        {note ? <span data-ask-note="">{note}</span> : null}
      </StatusLine>
      <form onSubmit={send} className="flex items-end gap-2" autoComplete="off">
        <Mic speech={speech} big={!inChat} />
        <textarea
          ref={(el) => {
            field.current = el;
            speech.setAskField(el);
          }}
          rows={1}
          data-wx-words={ASK_WORDS}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Escape" || !onEscape) return;
            e.preventDefault();
            onEscape();
          }}
          aria-label="Ask or direct the work"
          placeholder={inChat ? (canTalk(speech) ? CHAT_WORDS.field : CHAT_WORDS.typed) : askWords(speech, closed)}
          data-ask-field=""
          className="max-h-[calc(var(--wx-space-7)*4)] min-w-0 flex-1 resize-none overflow-y-auto rounded-sm border border-border-2 bg-surface px-3 py-2 text-text"
        />
        {chat && !inChat ? <ChatToggle open={chat.open} onToggle={chat.onToggle} /> : null}
        <Button type="submit" tone={closed ? "plain" : "primary"}>
          Ask
        </Button>
      </form>
    </>
  );
}

/**
 * Step 1.29's sheet, just above the bottom row, whose corners stay in reach, row S14. While it is open the row's own box
 * steps away, so a phone shows one field, never the sheet's and the row's at once. Nate's pick on phone-chat-layer.
 */
function AskSheet(props: AskFieldsProps) {
  // Esc closes it, before a float hears the key.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      askSheet.hide();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);
  return (
    <>
      <div data-ask-scrim="" aria-hidden="true" onClick={() => askSheet.hide()} className="fixed inset-x-0 top-0 bottom-[var(--wx-bottom-h)] z-40 bg-text/10" />
      {/* Nate, Dec 7: "The sheet never scrolls sideways." Planning's review, Dec 8: on Linux a long name made it wider than
          the screen. Its one column is the sheet's width and no wider, every row in it may shrink, and any word may
          break, so no text can widen it, in any font. */}
      <section role="dialog" aria-label="Ask" data-ask-sheet="" className="fixed inset-x-0 bottom-[var(--wx-bottom-h)] z-50 grid max-h-[80%] grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto overscroll-contain rounded-t-lg border-t border-border-2 bg-bg p-3 wrap-anywhere shadow-lifted [&>*]:min-w-0">
        <AskFields {...props} onSent={() => askSheet.hide()} />
      </section>
    </>
  );
}

/**
 * Nate's pick on phone-chat-layer, Dec 8: "The chat is its own screen on a phone". While it is open, the bottom row is
 * the chat's own foot: every chip, the mic, the one field, and Ask. The sheet and the row's corners step away.
 */
function PhoneChatFoot(props: AskFieldsProps & { quiet?: boolean | undefined; onEscape?: (() => void) | undefined }) {
  useEffect(() => askSheet.hide(), []);
  return (
    <div data-ask-box="" data-chat-foot="" className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-2 wrap-anywhere [&>*]:min-w-0">
      <AskFields {...props} inChat />
    </div>
  );
}
