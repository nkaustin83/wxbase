import { type Actor, type Asking, type Channel, type Heard, isGone, type Landed, type Line, type Person, type Pointer, type Post, type Posted, type Ref, type Sentence, type Surface, textOf } from "@wxbase/contracts";
import { Button, cx, Tip } from "@wxbase/ui";
import { createContext, Fragment, type KeyboardEvent, type ReactNode, use, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { inTime } from "./answer";
import { listens } from "./listens";
import type { BriefMarks } from "./brief";
import { LongWords } from "./long";
import { hasParts } from "./long-words";
import { InSentences, Mention, saidPieces } from "./mention";
import { submitOf, useNoAgent } from "./no-one";
import { NotRead } from "./not-read";
import { Sentences } from "./sentences";
import { keepClear } from "./stuck";
import { floatKeyOf, keepUnsent, unsentKey, unsentOf } from "./unsent";

/** The box stays at the float's foot. It sits flush with the foot, and a line brought into view lands above it. */
const staysBelow = (el: HTMLFormElement | null) => (el ? keepClear(el, "bottom", () => true) : undefined);

// Channels, row S7e, step 1.18. Built from Nate's answers of Dec 5. A record's channel shows in its float first: "Build
// the float first and stop for my look." Lines are dense on a desktop and stacked on a phone: "Show me dense at a
// float's width before a float stacks." Replies, one level deep. The box takes talk only: doing stays in the dock. A
// line that names you joins Needs you. Its author can change it, and its old words stay one press away. Removed leaves
// "Removed by its author" in its place. A thing whose channel has lines wears a small speech mark in quiet ink.

const keyOf = (p: Pointer) => `${p.app}/${p.type}/${p.id}`;
const time = (s: string) => Date.parse(s);

/**
 * What the speech mark needs: whether a thing's channel has lines, whether this person has read them all, and a way to
 * open the channel.
 */
export type TalkApi = { of: (p: Pointer) => { unread: boolean } | null; open: (r: Ref, from: DOMRect) => void };
export const TalkContext = createContext<TalkApi | null>(null);

/**
 * The speech mark, after a thing's name, only when its channel has lines. Quiet ink, never blue, never a number, rows
 * L7 and L4. Talk this person has not read fills it. Nate's pick on talk-mark-press, Dec 5: pressing it opens the
 * thing's channel, as pressing a folded corner opens its note. On a row, it sits beside the row's own button.
 */
export function TalkMark({ of, className }: { of: Ref; className?: string }) {
  const api = use(TalkContext);
  const t = api?.of(of);
  if (!api || !t) return null;
  return (
    <Tip says={t.unread ? "Open its channel. It has talk you have not read." : "Open its channel."}>
      <button
        type="button"
        data-talk-mark=""
        data-unread={t.unread ? "" : undefined}
        aria-label={t.unread ? `Open the channel on ${of.label}. It has talk you have not read` : `Open the channel on ${of.label}`}
        onClick={(e) => {
          e.stopPropagation();
          api.open(of, e.currentTarget.getBoundingClientRect());
        }}
        className={cx("wx-btn wx-talk-mark", className)}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M1.5 2h9a.5.5 0 0 1 .5.5v5.5a.5.5 0 0 1-.5.5H6l-3 2.25V8.5H1.5a.5.5 0 0 1-.5-.5V2.5a.5.5 0 0 1 .5-.5z" />
        </svg>
      </button>
    </Tip>
  );
}

// What a rail pin stands for, so right click can offer Open its channel on it. Row S7e, Nate's pick on channel-more-ways.
const spots = new WeakMap<Element, Ref>();
/** Marks a hidden spot inside a menu target as standing for a record. */
export const talkSpot = (r: Ref) => (el: Element | null) => {
  if (el) spots.set(el, r);
};
/** The record a menu target stands for, from its own spot. */
export function talkAt(target: Element): Ref | null {
  for (const el of target.querySelectorAll("[data-talk-spot]")) {
    if (el.closest("[data-menu-target]") !== target) continue;
    const r = spots.get(el);
    if (r) return r;
  }
  return null;
}

/** What the channel needs from the app: the seam's five calls for talk. */
export type TalkSeam = {
  post: (p: Post) => Promise<Posted>;
  talk: (asking: Asking, on: Pointer) => Promise<Channel>;
  seen: (asking: Asking, on: Pointer, at: string) => Promise<void>;
  heard: (asking: Asking) => Promise<Heard>;
  landed: (asking: Asking, tell: (l: Landed) => void) => () => void;
};
/** Step 2.11: a person who is asking, and the project they are in, when the app has more than one. The same object for the mount's life. */
export type PersonAsking = { who: Person; project?: string | undefined };

/** A record without one key. Outside the hook, so both compilers leave it as written. */
const without = <T,>(s: Readonly<Record<string, T>>, k: string): Record<string, T> => Object.fromEntries(Object.entries(s).filter(([x]) => x !== k));

/** What a person heard about one thing's channel. Outside the hook, so both compilers leave it as written, row P6. */
const talkOn = (heard: Heard | null, p: Pointer) => heard?.talk.find((t) => keyOf(t.on) === keyOf(p)) ?? null;

const newest = (lines: readonly Line[]) => lines.reduce<Line | null>((n, l) => (!n || time(l.at) > time(n.at) ? l : n), null);

/**
 * The talk this person sees: each channel they opened, what they have to hear about, and where each channel's unread
 * lines began when they opened it. Opening a channel is reading it, so the app is told.
 */
/**
 * The agent, for answering in talk, row S7e: who it is for this person, and how it answers an ask in a channel or a
 * thread. Its words come from the app, so a model never writes them, row J10. Step 2.55: null where there is no agent. Then no line is
 * answered in its name.
 */
export type TalkAgent = { actor: Extract<Actor, { kind: "agent" }>; answer: ((ask: Line, c: Channel) => Promise<Sentence>) | null };

/**
 * Step 2.11: what the page shows for a channel that did not come. One the app has none of says so. A read that did not work says
 * that, and lines already here stay. Outside the hook: Babel's compiler refuses a caught error that a change of state reads.
 */
const notCome =
  (k: string, e: unknown) =>
  (cs: Record<string, Channel | "missing" | "unread">): Record<string, Channel | "missing" | "unread"> =>
    isGone(e) ? { ...cs, [k]: "missing" } : cs[k] && typeof cs[k] !== "string" ? cs : { ...cs, [k]: "unread" };
/** What this person has heard stays as it was, when a read of it does not work. */
const asBefore = () => undefined;
/** What the box says when nothing came back. Its words stay in it. */
const NOT_SAID = "No answer came back, so it may not be there. Look before you press again.";

/** Step 2.12: what was heard, with the Brief's marks as they were when it was asked for. brief-marks.ts says why. */
type Said = { heard: Heard; askedWith: BriefMarks | undefined };
const hearWith = (seam: TalkSeam, asking: PersonAsking, marks: (() => BriefMarks) | undefined): Promise<Said> => {
  const askedWith = marks?.();
  return seam.heard(asking).then((heard) => ({ heard, askedWith }));
};

export function useTalk(seam: TalkSeam, asking: PersonAsking, o: { newId: () => string; where: Surface; agent?: TalkAgent | undefined; marks?: (() => BriefMarks) | undefined }) {
  const me = asking.who;
  const marks = o.marks;
  const [said, setSaid] = useState<Said | null>(null);
  const heard = said ? said.heard : null;
  const [channels, setChannels] = useState<Record<string, Channel | "missing" | "unread">>({});
  const [since, setSince] = useState<Record<string, string | null>>({});
  // How many times talk landed in each channel or thread. An open one reads itself again when it changes.
  const [fresh, setFresh] = useState<Record<string, number>>({});
  useEffect(() => {
    void hearWith(seam, asking, marks).then(setSaid, asBefore);
  }, [seam, asking, marks]);
  // Row S7e: a line lands from anyone, anywhere. Nate's answer: "Nothing pops up." The count, the speech marks, and an
  // open channel read again. Nothing moves on the screen.
  useEffect(
    () =>
      listens("a channel's new lines", () =>
        seam.landed(asking, (l) => {
          const k = keyOf(l.on);
          setFresh((f) => ({ ...f, [k]: (f[k] ?? 0) + 1 }));
          void hearWith(seam, asking, marks).then(setSaid, asBefore);
        }),
      ),
    [seam, asking, marks],
  );
  const hear = () => hearWith(seam, asking, marks).then(setSaid, asBefore);
  const load = async (on: Pointer) => {
    const k = keyOf(on);
    let c: Channel;
    try {
      c = await seam.talk(asking, on);
    } catch (e) {
      setChannels(notCome(k, e));
      return;
    }
    setChannels((cs) => ({ ...cs, [k]: c }));
    setSince((s) => (k in s ? s : { ...s, [k]: c.seen }));
    const last = newest(c.lines);
    if (last && (c.seen === null || time(last.at) > time(c.seen))) await seam.seen(asking, on, last.at);
    await hear();
  };
  return {
    me,
    heard,
    said,
    channels,
    since,
    /** How many times talk landed in each channel or thread, by its key. */
    fresh,
    load,
    /** Closing a channel forgets where its unread lines began, so the next look starts from what was read. */
    forget(on: Pointer) {
      setSince((s) => without(s, keyOf(on)));
    },
    /** Says, changes, or removes a line. Null when it went through, or why not, in words a person reads. */
    async post(on: Pointer, line: Post["line"]): Promise<string | null> {
      // Step 2.29: one that never answers, or a lost connection, left the box shut for good. The channel is read again, so a line that did go is there.
      const p = await inTime(seam.post({ caller: { ...asking, how: "click", where: o.where }, line })).catch(() => null);
      if (!p) {
        void load(on).catch(() => undefined);
        return NOT_SAID;
      }
      if (!p.posted) return p.why;
      // Row S7e: a line that asks the agent gets its answer, as a reply, through the same call, with the agent's caller.
      const say = o.agent?.answer;
      if (line.do === "say" && line.asks && o.agent && say) {
        const asked = p.line;
        const by = o.agent;
        // The person's line is said, whatever comes of its answer.
        const answer = async () => {
          await load(on);
          const words = await say(asked, await seam.talk(asking, on));
          await seam.post({ caller: { ...asking, who: by.actor, how: "ask", where: o.where }, line: { do: "say", id: o.newId(), to: asked.to, words, names: [], replyTo: asked.replyTo ?? asked.id, answers: asked.id } });
        };
        await inTime(answer()).catch(() => undefined);
      }
      await inTime(load(on)).catch(() => undefined);
      return null;
    },
    newId: o.newId,
    /** The agent's name, for @, when it answers in talk here. */
    agentName: o.agent?.actor.name ?? null,
    /** For the speech mark. */
    of: (p: Pointer) => talkOn(heard, p),
  };
}
export type Talk = ReturnType<typeof useTalk>;

const clock = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en", { weekday: "long", month: "short", day: "numeric" });
const full = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString();

/** The mark after a name in a list, "A, B and C": a comma, none before the and, and `last` after the last one. Step 1.103. */
const listMark = (i: number, n: number, last: string): string | undefined => (i === n - 1 ? last : i < n - 2 ? "," : undefined);

/** Who said it, as a person reads it. The agent's line names who it acted for, row S7b. */
export const saidBy = (a: Actor) => (a.kind === "agent" ? `${a.name}, for ${a.actingFor}` : a.name);

/** Words, with each record a mention, and each person the line names as @ and their name, in label weight. Never blue. */
export function LineWords({ words, names, agent }: { words: Sentence; names: readonly Person[]; agent?: string | null | undefined }) {
  // A line that asks the agent names it as it names a person, row S7e.
  const tags = [...names.map((p) => `@${p.name}`), ...(agent ? [`@${agent}`] : [])].sort((a, b) => b.length - a.length);
  const named = (text: string, at: number): ReactNode[] => {
    const out: ReactNode[] = [];
    let rest = text;
    let k = 0;
    while (rest) {
      let first = -1;
      let tag = "";
      for (const t of tags) {
        const i = rest.indexOf(t);
        if (i >= 0 && (first < 0 || i < first)) [first, tag] = [i, t];
      }
      if (first < 0) {
        out.push(<Fragment key={`${at}-${k++}`}>{rest}</Fragment>);
        break;
      }
      if (first > 0) out.push(<Fragment key={`${at}-${k++}`}>{rest.slice(0, first)}</Fragment>);
      out.push(
        <b key={`${at}-${k++}`} data-named="" className="font-label">
          {tag}
        </b>,
      );
      rest = rest.slice(first + tag.length);
    }
    return out;
  };
  return (
    <InSentences
      pieces={saidPieces(words)}
      draw={(p, i) =>
        p.to ? (
          <Mention key={i} to={p.to} mark={p.mark} alone={p.alone}>
            {p.text}
          </Mention>
        ) : (
          <Fragment key={i}>{named(p.text, i)}</Fragment>
        )
      }
    />
  );
}

type Shown = { old: Readonly<Record<string, true>>; removedWords: Readonly<Record<string, true>> };

/** Step 1.66, Lines' door 23: whether this person is offered Remove. The app says, or else only its author. */
export const mayRemove = (l: Line, me: Person) => l.removable ?? (l.by.kind === "person" && l.by.id === me.id);
/** What a removed line says to this person. Row S7e. */
export function removedWords(l: Line, me: Person): string {
  const by = l.removedBy ?? l.by;
  if (by.kind === "person" && by.id === me.id) return "Removed by you.";
  return l.removedBy ? "Removed by the owner." : "Removed by its author.";
}

/** One line, dense or stacked, with what can be done to it. */
function LineRow(props: {
  line: Line;
  me: Person;
  stacked: boolean;
  readOnly: boolean;
  reply: boolean;
  shown: Shown;
  toggle: (what: keyof Shown, id: string) => void;
  confirming: boolean;
  onReply: (l: Line) => void;
  onChange: (l: Line) => void;
  onRemove: (l: Line, sure: boolean) => void;
  /** The agent's name, to show @ and its name in a line that asks it. */
  agentName: string | null;
  /** Row S27: the line Find found, marked in quiet ink. Never blue, row L7. */
  found: boolean;
}) {
  const { line: l, me, stacked, readOnly, reply, shown, toggle, confirming, onReply, onChange, onRemove, agentName, found } = props;
  const mine = l.by.kind === "person" && l.by.id === me.id;
  const who = saidBy(l.by);
  const at = clock.format(new Date(l.at));
  const when = (
    <time dateTime={l.at} title={full.format(new Date(l.at))} className="font-num text-xs text-text-2">
      {at}
    </time>
  );
  const name = <b className="font-label">{who}</b>;
  const words = l.removed ? (
    <span data-removed="" className="text-text-2">
      {removedWords(l, me)}
      {mine && l.words !== undefined ? (
        <>
          {" "}
          <button type="button" data-show-removed="" aria-pressed={!!shown.removedWords[l.id]} onClick={() => toggle("removedWords", l.id)} className="wx-btn text-xs text-text-2 underline hover:text-text">
            {shown.removedWords[l.id] ? "Hide its words" : "Show its words"}
          </button>
          {shown.removedWords[l.id] ? (
            <span className="block text-text-2">
              It said: <LineWords words={l.words} names={l.names} />
            </span>
          ) : null}
        </>
      ) : null}
    </span>
  ) : (
    <span className="wrap-anywhere">
      {/* Step 2.23: an answer of the agent's, saved here from a chat, keeps its lists and its code. */}
      {l.words === undefined ? null : l.by.kind === "agent" && typeof l.words === "string" && hasParts(l.words) ? <LongWords text={l.words} /> : <LineWords words={l.words} names={l.names} agent={l.asks ? agentName : null} />}
      {l.was.length ? (
        <>
          {" "}
          <span className="text-xs text-text-2">Changed.</span>{" "}
          <button type="button" data-show-old="" aria-pressed={!!shown.old[l.id]} onClick={() => toggle("old", l.id)} className="wx-btn text-xs text-text-2 underline hover:text-text">
            {shown.old[l.id] ? "Hide its old words" : "Show its old words"}
          </button>
        </>
      ) : null}
    </span>
  );
  // A removed line shows only that it was removed. Its older words go with it, even if they were open. The review of
  // step 1.18, finding 8.
  const old = !l.removed && shown.old[l.id] && l.was.length ? (
    <ul data-old-words="" className="m-0 grid list-none gap-px p-0 text-xs text-text-2">
      {l.was.map((w) => (
        <li key={w.at}>
          It said: {textOf(w.words)} Until {clock.format(new Date(w.at))}.
        </li>
      ))}
    </ul>
  ) : null;
  const canAct = !readOnly && !l.removed;
  const acts = canAct ? (
    <span
      data-line-acts=""
      className={cx(
        "flex gap-1",
        // Dense, on a desktop: just above the line's right end, shown when the line is pointed at or holds focus. Above
        // it, never over it, so they never cover a link in the line you point at. Stacked: always there, under it.
        !stacked && "absolute right-0 bottom-full z-10 rounded-sm border border-border bg-surface opacity-0 pointer-events-none group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
      )}
    >
      {confirming ? (
        <>
          <span className="self-center text-xs text-text-2">Remove it for everyone?</span>
          <Button tone="quiet" data-menu-item="" onClick={() => onRemove(l, true)}>
            Remove it
          </Button>
          <Button tone="quiet" data-menu-item="" onClick={() => onRemove(l, false)}>
            Keep it
          </Button>
        </>
      ) : (
        <>
          {reply ? (
            <Button tone="quiet" data-menu-item="" onClick={() => onReply(l)}>
              Reply
            </Button>
          ) : null}
          {mine ? (
            <Button tone="quiet" data-menu-item="" onClick={() => onChange(l)}>
              Change
            </Button>
          ) : null}
          {mayRemove(l, me) ? (
            <Button tone="quiet" data-menu-item="" onClick={() => onRemove(l, false)}>
              Remove
            </Button>
          ) : null}
        </>
      )}
    </span>
  ) : null;
  return (
    <div
      data-line={l.id}
      data-by={l.by.kind}
      data-asks={l.asks ? "" : undefined}
      data-mine={mine ? "" : undefined}
      data-line-found={found ? "" : undefined}
      data-menu-target={`A line by ${who}`}
      className={cx("group relative grid gap-px py-1", found && "-mx-1 rounded-sm bg-bg-2 px-1")}
    >
      {stacked ? (
        <>
          <p className="m-0 flex flex-wrap items-baseline gap-x-2">
            {name}
            {when}
          </p>
          <p className="m-0">{words}</p>
        </>
      ) : (
        <p className="m-0 wrap-anywhere">
          {when} {name} {words}
        </p>
      )}
      {old}
      {acts}
    </div>
  );
}

/** Where a person typed @, and what they have typed after it, when it could still be a name. */
const naming = (text: string, caret: number) => {
  const m = /(^|\s)@([^@\n]{0,40})$/.exec(text.slice(0, caret));
  return m ? { from: caret - (m[2]?.length ?? 0) - 1, typed: m[2] ?? "" } : null;
};
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The box: talk only, row S7e. Enter sends, Shift Enter starts a new line, and @ names someone. */
function TalkBox(props: {
  about: string;
  people: readonly Person[];
  replyingTo: Line | null;
  changing: Line | null;
  stop: () => void;
  send: (words: string, names: Person[], asks: boolean) => Promise<string | null>;
  /** The agent's name, when it answers here. @ offers it beside the people, and a line that names it asks it. */
  agent?: string | null;
  /**
   * Row S7a, Nate's ruling of Dec 7: words not sent are never thrown away. Where this box's new words are kept for the
   * visit, so the box starts with them when it opens again. A line being changed keeps its own words, not these.
   */
  draft?: string | undefined;
}) {
  const { about, people, replyingTo, changing, stop, send, agent, draft } = props;
  // Step 2.55: with no agent, @ still offers it, and it says so when picked. Not by a name, since an app with none may have made one up.
  const none = useNoAgent();
  const candidates = [...people.map((p) => ({ id: p.id, name: p.name, label: p.name, no: null })), ...(agent ? [{ id: "agent", name: none ? "agent" : agent, label: none ? "The agent" : `${agent}, the agent`, no: none }] : [])];
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setWords] = useState(changing?.words !== undefined ? textOf(changing.words) : draft ? unsentOf(draft) : "");
  const setText = (next: string) => {
    setWords(next);
    if (draft && !changing) keepUnsent(draft, next);
  };
  // Where the caret goes once the words change, after a name is picked.
  const caretTo = useRef<number | null>(null);
  useLayoutEffect(() => {
    const at = caretTo.current;
    if (at === null) return;
    caretTo.current = null;
    box.current?.setSelectionRange(at, at);
  }, [text]);
  const [caret, setCaret] = useState(0);
  const [pick, setPick] = useState(0);
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Where Esc shut the list of names, so it stays shut until the next @.
  const [shut, setShut] = useState<number | null>(null);
  const at = naming(text, caret);
  const matches = at ? candidates.filter((p) => fold(p.name).startsWith(fold(at.typed)) && !text.includes(`@${p.name}`)).slice(0, 5) : [];
  const open = matches.length > 0 && shut !== at?.from;
  const name = (p: (typeof matches)[number] | undefined) => {
    if (!at || !p) return;
    if (p.no) return p.no.tell(document.getElementById(`${id}-p${matches.indexOf(p)}`) ?? document.body);
    const next = `${text.slice(0, at.from)}@${p.name} ${text.slice(caret)}`;
    const end = at.from + p.name.length + 2;
    setText(next);
    setCaret(end);
    setPick(0);
    // The caret goes after the name as soon as the words change, before the next key can land. A frame later was too
    // late for a fast typist: a letter typed in that frame landed after the caret.
    caretTo.current = end;
  };
  const submit = async () => {
    const words = text.trim();
    if (!words || busy) return;
    setBusy(true);
    const asks = !!agent && (words.includes(`@${agent}`) || (!!none && /@agent\b/i.test(words)));
    const said = await send(
      words,
      people.filter((p) => words.includes(`@${p.name}`)),
      asks && !none,
    );
    setBusy(false);
    if (said) {
      setWhy(said);
      return;
    }
    // The line is said, as any line is. A person who named the agent in it hears why no answer comes.
    if (asks) none?.tell(submitOf(box.current?.form));
    setText("");
    setCaret(0);
    setWhy(null);
  };
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setPick((n) => (n + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
      return;
    }
    if (open && (e.key === "Enter" || e.key === "Tab")) {
      e.preventDefault();
      name(matches[pick] ?? matches[0]);
      return;
    }
    if (e.key === "Escape" && (open || replyingTo || changing)) {
      // The box's own Esc. The float under it stays.
      e.preventDefault();
      if (open) setShut(at?.from ?? null);
      else stop();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  };
  // Replying or changing starts where you type.
  useEffect(() => {
    if (replyingTo || changing) box.current?.focus();
  }, [replyingTo, changing]);
  return (
    <form
      ref={staysBelow}
      data-talk-box=""
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      // It stays at the float's bottom while the lines scroll, so Send is always in reach.
      className="sticky bottom-0 grid gap-1 border-t border-border bg-surface pt-2"
    >
      {replyingTo ? (
        <p data-replying="" className="m-0 flex flex-wrap items-center gap-2 text-xs text-text-2">
          Replying to {saidBy(replyingTo.by)}.
          <Button tone="quiet" onClick={stop}>
            Stop replying
          </Button>
        </p>
      ) : null}
      {changing ? (
        <p data-changing="" className="m-0 flex flex-wrap items-center gap-2 text-xs text-text-2">
          <span>
            <Sentences words="Changing your line. Its old words stay one press away." />
          </span>
          <Button tone="quiet" onClick={stop}>
            Keep it as it was
          </Button>
        </p>
      ) : null}
      <div className="relative">
        <textarea
          ref={box}
          id={`${id}-box`}
          data-talk-words=""
          data-wx-words={draft && !changing ? draft : undefined}
          aria-label={`Say something in ${about}`}
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-autocomplete="list"
          aria-controls={`${id}-people`}
          aria-activedescendant={open ? `${id}-p${pick}` : undefined}
          value={text}
          rows={2}
          placeholder="Say something. Type @ to name someone."
          onChange={(e) => {
            setText(e.target.value);
            setCaret(e.target.selectionStart);
            setPick(0);
            setWhy(null);
            // Step 2.55: once the @ is gone, the next one opens the list again, also in the same spot.
            if (!naming(e.target.value, e.target.selectionStart)) setShut(null);
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onKeyDown={keys}
          className="w-full resize-none rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm text-text"
        />
        <ul id={`${id}-people`} role="listbox" aria-label="People to name" hidden={!open} className="absolute bottom-full left-0 z-10 m-0 mb-1 grid min-w-full list-none rounded-sm border border-border-2 bg-surface p-1 shadow-lifted">
          {matches.map((p, i) => (
            <li
              key={p.id}
              id={`${id}-p${i}`}
              role="option"
              aria-selected={i === pick}
              data-name-pick={p.id}
              onPointerMove={() => setPick(i)}
              onPointerDown={(e) => {
                e.preventDefault();
                setPick(i);
                name(p);
              }}
              className={cx("cursor-pointer rounded-sm px-2 py-1 text-sm", i === pick && "bg-bg-2")}
            >
              {p.label}
            </li>
          ))}
        </ul>
      </div>
      {why ? (
        <p role="status" data-talk-why="" className="m-0 text-xs text-attn">
          {why}
        </p>
      ) : null}
      <div className="flex items-center justify-end gap-2">
        <Button type="submit" tone="primary" disabled={!text.trim() || busy}>
          {changing ? "Save the change" : "Send"}
        </Button>
      </div>
    </form>
  );
}

/**
 * A record's channel, in its float. Lines oldest first, with a day's name where the day changes, and a line where the
 * talk you have not read begins. Replies sit under their line, one level deep. When its record is gone, it says so with
 * the name it had, and takes no new lines.
 */
export function ChannelView(props: {
  t: Talk;
  on: Ref;
  /** The line it was opened for, from Needs you. The box replies to it. */
  line?: string | undefined;
  /**
   * The line it was opened at, from Find anything, row S27. Nate's answer, Dec 5: "Yes. Find finds a line by its words,
   * under its channel's record". It is shown and marked. The box does not reply to it until you press Reply.
   */
  at?: string | undefined;
  people: readonly Person[];
  stacked: boolean;
}) {
  const { t, on, line, at, people, stacked } = props;
  const k = keyOf(on);
  const c = t.channels[k];
  // A channel loads once for each record it shows, and forgets where its unread lines began when it goes.
  // The talk's functions are new on each draw, so the latest are held here, and only a new record loads again.
  const latest = useRef({ t, on });
  useEffect(() => {
    latest.current = { t, on };
  });
  useEffect(() => {
    const { t: talk, on: shown } = latest.current;
    void talk.load(shown);
    return () => talk.forget(shown);
  }, [k]);
  // A line landed here while it is open: read it again. You are looking at it, so it is read.
  const landed = t.fresh[k] ?? 0;
  useEffect(() => {
    if (!landed) return;
    const { t: talk, on: shown } = latest.current;
    void talk.load(shown);
  }, [landed]);
  const [replyTo, setReplyTo] = useState<string | null>(line ?? null);
  const [changing, setChanging] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>({ old: {}, removedWords: {} });
  const end = useRef<HTMLDivElement>(null);
  const whole = useRef<HTMLDivElement>(null);
  const count = c && typeof c !== "string" ? c.lines.length : 0;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [count]);
  // The line Find found, in view once its channel has loaded. At the top, so the box, which stays at the bottom, never
  // covers it on a phone's short sheet. A line said later still brings the end into view.
  const loaded = count > 0;
  useEffect(() => {
    if (at && loaded) whole.current?.querySelector(`[data-line="${CSS.escape(at)}"]`)?.scrollIntoView({ block: "start" });
  }, [at, loaded]);
  // Opened for a line that names you, from Needs you: the end, with its box, is in view first, then that line, so you
  // read it and answer it with no drag. The planning room's review of step 1.18, finding 2.
  useEffect(() => {
    if (line && !at && loaded) whole.current?.querySelector(`[data-line="${CSS.escape(line)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [line, at, loaded]);
  if (c === "missing") return <p className="m-0 text-text-2">This app keeps no channel for it.</p>;
  if (c === "unread") return <NotRead says="Its channel could not be read." again={() => void t.load(on)} />;
  if (!c) return <p className="m-0 text-text-2">Opening its channel.</p>;
  const tops = c.lines.filter((l) => l.replyTo === undefined);
  const repliesTo = (id: string) => c.lines.filter((l) => l.replyTo === id);
  // A reply to a reply answers the line it is under, so replies stay one level deep.
  const target = (id: string | null) => {
    const l = id ? c.lines.find((x) => x.id === id) : undefined;
    return l?.replyTo !== undefined ? (c.lines.find((x) => x.id === l.replyTo) ?? null) : (l ?? null);
  };
  const replyingTo = target(replyTo);
  const changingLine = changing ? (c.lines.find((x) => x.id === changing) ?? null) : null;
  const read = t.since[k];
  const firstUnread = read === undefined ? null : (c.lines.find((l) => !(l.by.kind === "person" && l.by.id === t.me.id) && (read === null || time(l.at) > time(read)))?.id ?? null);
  const toggle = (what: keyof Shown, id: string) => setShown((s) => ({ ...s, [what]: s[what][id] ? without(s[what], id) : { ...s[what], [id]: true } }));
  const row = (l: Line, reply: boolean) => (
    <LineRow
      agentName={t.agentName}
      line={l}
      me={t.me}
      stacked={stacked}
      readOnly={c.gone}
      reply={reply}
      shown={shown}
      toggle={toggle}
      confirming={confirm === l.id}
      found={at === l.id}
      onReply={(x) => {
        setChanging(null);
        setReplyTo(x.id);
      }}
      onChange={(x) => {
        setReplyTo(null);
        setChanging(x.id);
      }}
      onRemove={(x, sure) => {
        if (sure) {
          setConfirm(null);
          void t.post(on, { do: "remove", id: x.id });
        } else {
          setConfirm(confirm === x.id ? null : x.id);
        }
      }}
    />
  );
  const send = async (words: string, names: Person[], asks: boolean) => {
    const why = changingLine
      ? await t.post(on, { do: "change", id: changingLine.id, words, names })
      : await t.post(on, { do: "say", id: t.newId(), to: c.thread ? { thread: c.thread.id } : { record: c.on }, words, names, ...(replyingTo ? { replyTo: replyingTo.id } : {}), ...(asks ? { asks: true } : {}) });
    if (!why) {
      setChanging(null);
      setReplyTo(null);
    }
    return why;
  };
  const stop = () => {
    setReplyTo(null);
    setChanging(null);
  };
  return (
    <div ref={whole} data-channel={k} data-thread={c.thread ? "" : undefined} data-stacked={stacked ? "" : undefined} data-gone={c.gone ? "" : undefined} className="grid gap-2">
      {c.thread ? (
        // Row S7e: a thread answers to its set of records, and only its people see it.
        <div data-thread-about="" className="grid gap-px text-xs text-text-2">
          <p className="m-0">
            About{" "}
            {c.thread.about.map((r, i, all) => (
              <Fragment key={`${r.type}/${r.id}`}>
                {i ? (i === all.length - 1 ? " and " : " ") : null}
                <Mention to={r} mark={listMark(i, all.length, ".")}>
                  {r.label}
                </Mention>
              </Fragment>
            ))}
          </p>
          <p data-thread-people="" className="m-0">
            Only its people see it: {c.thread.people.map((p) => (p.id === t.me.id ? "you" : p.name)).join(", ")}.
          </p>
        </div>
      ) : c.gone ? (
        <p data-channel-gone="" className="m-0 rounded-sm bg-bg-2 px-2 py-1 text-text-2">
          <Sentences words={`Its record is gone. It was ${c.on.label}. The talk stays, read only.`} />
        </p>
      ) : (
        <p className="m-0 text-xs text-text-2">Whoever can open {c.on.label} sees what is said here.</p>
      )}
      {tops.length ? (
        <ol aria-label={c.thread ? `The thread ${c.on.label}` : `The channel on ${c.on.label}`} className="m-0 grid list-none p-0">
          {tops.map((l, i) => {
            const before = tops[i - 1];
            return (
              <li key={l.id} data-line-group={l.id}>
                {!before || !sameDay(before.at, l.at) ? (
                  <p data-day="" className="m-0 mt-2 text-center text-xs font-label text-text-2">
                    {day.format(new Date(l.at))}
                  </p>
                ) : null}
                {firstUnread === l.id ? (
                  <p data-unread-from="" className="m-0 border-t border-border-2 pt-1 text-xs text-text-2">
                    New since you last looked
                  </p>
                ) : null}
                {row(l, true)}
                {repliesTo(l.id).length ? (
                  <ol aria-label={`Replies to ${saidBy(l.by)}`} className="m-0 ml-4 grid list-none p-0">
                    {repliesTo(l.id).map((r) => (
                      <li key={r.id}>
                        {firstUnread === r.id ? (
                          <p data-unread-from="" className="m-0 border-t border-border-2 pt-1 text-xs text-text-2">
                            New since you last looked
                          </p>
                        ) : null}
                        {row(r, false)}
                      </li>
                    ))}
                  </ol>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="m-0 text-text-2"><Sentences words="No talk here yet. Say the first line." /></p>
      )}
      {c.gone ? null : (
        <TalkBox
          key={changingLine?.id ?? "new"}
          about={c.thread ? `the thread ${c.on.label}` : `the channel on ${c.on.label}`}
          // In a thread, @ names only its people: no one else can see it.
          people={(c.thread ? c.thread.people : people).filter((p) => p.id !== t.me.id)}
          replyingTo={replyingTo}
          changing={changingLine}
          stop={stop}
          send={send}
          // A changed line never asks again: the agent answers an ask once.
          agent={changingLine ? null : t.agentName}
          // Row S7a: words typed here and not sent stay with this float, for the visit.
          draft={unsentKey(floatKeyOf(on), "talk")}
        />
      )}
      <div ref={end} />
    </div>
  );
}

/** Names in a list, as a person says them: one, one and two, or one, two, and three. */
const listOf = (names: readonly string[]) => (names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`);

/**
 * Starting a thread, in its own float. Row A15, Nate's answer on Dec 5: "Yes. Start a thread takes the tray's records,
 * and you pick the people". Its title starts as what it is about, and its first line is said with it. Only the people
 * picked, and the person who starts it, see it.
 */
export function StartThread({
  t,
  about,
  people,
  onStarted,
  draft,
}: {
  t: Talk;
  about: readonly Ref[];
  people: readonly Person[];
  onStarted: (thread: Ref) => void;
  /** Row S7a: the new thread's float, by its key, so a title or first line typed and not sent is kept for the visit. */
  draft?: string | undefined;
}) {
  const id = useId();
  const [threadId] = useState(t.newId);
  const startTitle = `About ${listOf(about.map((r) => r.label))}`;
  const [title, setTitleNow] = useState(() => (draft ? unsentOf(unsentKey(draft, "title")) : "") || startTitle);
  const [picked, setPicked] = useState<Readonly<Record<string, true>>>({});
  const [words, setWordsNow] = useState(() => (draft ? unsentOf(unsentKey(draft, "words")) : ""));
  // A title left as it started is not words a person typed.
  const setTitle = (v: string) => {
    setTitleNow(v);
    if (draft) keepUnsent(unsentKey(draft, "title"), v === startTitle ? "" : v);
  };
  const setWords = (v: string) => {
    setWordsNow(v);
    if (draft) keepUnsent(unsentKey(draft, "words"), v);
  };
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const others = people.filter((p) => p.id !== t.me.id);
  const chosen = others.filter((p) => picked[p.id]);
  const start = async () => {
    const said = words.trim();
    const named = title.trim();
    const missing = !named ? "Give it a title." : !chosen.length ? "Pick at least one person." : !said ? "Say its first line." : null;
    if (missing) {
      setWhy(missing);
      return;
    }
    setBusy(true);
    const on = { app: about[0]?.app ?? "wx", type: "thread", id: threadId };
    const refused = await t.post(on, { do: "start", thread: { id: threadId, title: named, about: [...about], people: chosen }, id: `${threadId}-1`, words: said, names: chosen.filter((p) => said.includes(`@${p.name}`)) });
    setBusy(false);
    if (refused) {
      setWhy(refused);
      return;
    }
    // Said, so nothing is left unsent.
    setTitle(startTitle);
    setWords("");
    onStarted({ ...on, label: named });
  };
  return (
    <form
      data-start-thread=""
      onSubmit={(e) => {
        e.preventDefault();
        void start();
      }}
      className="grid gap-3"
    >
      <p className="m-0 text-xs text-text-2">
        About{" "}
        {about.map((r, i, all) => (
          <Fragment key={`${r.type}/${r.id}`}>
            {i ? (i === all.length - 1 ? " and " : " ") : null}
            <Mention to={r} mark={listMark(i, all.length, ",")}>
              {r.label}
            </Mention>
          </Fragment>
        ))}{" "}
        from the tray. Only the people you pick, and you, see it.
      </p>
      <label htmlFor={`${id}-title`} className="grid gap-1 text-xs font-label text-text-2">
        Its title
        <input id={`${id}-title`} data-thread-title="" data-wx-words={draft ? unsentKey(draft, "title") : undefined} value={title} onChange={(e) => setTitle(e.target.value)} className="rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm font-normal text-text" />
      </label>
      <fieldset className="m-0 grid gap-1 border-0 p-0">
        <legend className="mb-1 p-0 text-xs font-label text-text-2">Who is in it, with you</legend>
        {others.map((p) => (
          <label key={p.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" data-thread-person={p.id} checked={!!picked[p.id]} onChange={(e) => setPicked((s) => (e.target.checked ? { ...s, [p.id]: true } : without(s, p.id)))} />
            {p.name}
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-words`} className="grid gap-1 text-xs font-label text-text-2">
        Its first line
        <textarea id={`${id}-words`} data-thread-words="" data-wx-words={draft ? unsentKey(draft, "words") : undefined} rows={3} value={words} onChange={(e) => setWords(e.target.value)} className="resize-y rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm font-normal text-text" />
      </label>
      {why ? (
        <p role="status" data-talk-why="" className="m-0 text-xs text-attn">
          {why}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" tone="primary" disabled={busy}>
          Start the thread
        </Button>
      </div>
    </form>
  );
}
