import { type Call, type Ref, type Sentence, textOf } from "@wxbase/contracts";
import { Button, Card as Box, cx, Notice, Tag } from "@wxbase/ui";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { UNDONE } from "./calm";
import { type DecideCard, From, leadOf, madeBy, ONE_CARD, type OneWay, refusal, WAITS_ON_YOU, Work } from "./card-parts";
import { ActionForm, ASKED_FIRST, type Inputs, NotDone, type Pressed, usePress } from "./form";
import { keyboardIsFree } from "./keyboard-free";
import { aimedAt, typing } from "./keys";
import { Said } from "./mention";
import { NoteSpot } from "./notes";

// Step 2.65, release 0.14.0, item 102: one thing at a time, for Needs you. One card, all it can do side by side, and a key for each. Nate's
// pick on one-keys, Dec 31: "Numbers: 1, 2, 3, in the order of the buttons". It goes through the cards the Brief has, in the Brief's order
// and through its filter, so what an app could not judge is a card of its own kind, and nothing here knows an app. Ledger rows F1, F5 and S24.

/** The cards of one round, in the order they were first seen. One that is done or gone keeps its place, and a new one goes to the end. */
export function roundOf(round: readonly DecideCard[], now: readonly DecideCard[]): readonly DecideCard[] {
  const byId = new Map(now.map((c) => [c.id, c]));
  const kept = round.map((c) => byId.get(c.id) ?? c);
  const added = now.filter((c) => !round.some((r) => r.id === c.id));
  return !added.length && kept.every((c, i) => c === round[i]) ? round : [...kept, ...added];
}

/** How a card stands: open, waiting for a yes, done and what was said of it, or off the list with nothing done here. */
export type Stands = { is: "open" } | { is: "off" } | { is: "waits" | "done"; says: Sentence };
export type Told = { done: Readonly<Record<string, Sentence>>; did: Readonly<Record<string, Sentence>>; back: Readonly<Record<string, true>>; waits: string | null };
/** `did` is what was done in this round: the Brief lets go of a card's receipt once the app no longer sends the card. */
export function standsNow(id: string, listed: boolean, t: Told): Stands {
  const says = t.done[id];
  if (says) return { is: id === t.waits ? "waits" : "done", says };
  // Just taken back, and the app has not sent its list again. Or it did, and then the card is in it.
  if (listed || t.back[id]) return { is: "open" };
  const did = t.did[id];
  return did ? { is: "done", says: did } : { is: "off" };
}

/** The next open one after this, or null: what comes after the last is the end, where what was passed over is offered. */
export const nextOpen = (round: readonly DecideCard[], from: string, open: (id: string) => boolean): string | null => round.slice(round.findIndex((c) => c.id === from) + 1).find((c) => open(c.id))?.id ?? null;

/** A call's words on its button: the card's own call by its verb, as on the page of cards. The others, and each of a short list, in full. */
const saysOn = (card: DecideCard, lead: Call | null, c: Call): string => (card.band === "likely" && c === lead ? c.action.verb : c.says);

/** A hand that holds a key down, or hits it twice, means it once. The next card's keys wait until it has been there this long. */
const TOO_SOON = 250;
/** Whether a key is meant for the card: not one that is typed, held down or part of a shortcut, and not with the focus in a float or the pane. */
const forTheCard = (e: globalThis.KeyboardEvent): boolean => {
  const on = aimedAt(e);
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(on) || document.querySelector("dialog[open]")) return false;
  return !(on instanceof Element) || on === document.body || on === document.documentElement || !!on.closest('[data-region="stage"]');
};
/** The keys of one part, while it is drawn. True once it took the key. Outside the components, so both compilers leave it as written, row P6. */
const listenFor = (take: (e: globalThis.KeyboardEvent) => boolean) => {
  const on = (e: globalThis.KeyboardEvent) => {
    if (forTheCard(e) && take(e)) e.preventDefault();
  };
  document.addEventListener("keydown", on);
  return () => document.removeEventListener("keydown", on);
};
/** After a press the button that had the focus is gone. It goes to what stands there now, and only then: a person who is elsewhere stays there. */
const takeFocus = () => {
  const card = document.getElementById(ONE_CARD);
  if (keyboardIsFree(card)) card?.focus({ preventScroll: true });
};
/** The next card is seen from its top. Pressed at the foot of a tall one, its top would be out of sight. One whose top shows stays where it is. */
const seeItsTop = () => {
  const card = document.getElementById(ONE_CARD);
  const stage = card?.closest<HTMLElement>('[data-region="stage"]');
  const room = stage ? Number.parseFloat(getComputedStyle(stage).scrollPaddingTop) || 0 : 0;
  if (card && stage && card.getBoundingClientRect().top < stage.getBoundingClientRect().top + room) card.closest("[data-one-by-one]")?.scrollIntoView({ block: "start" });
};

function Key({ children, on = false }: { children: string; on?: boolean }) {
  return (
    <kbd aria-hidden="true" className={cx("rounded-sm border px-1 font-num text-xs max-desk:hidden", on ? "border-on-accent" : "border-border-2 bg-bg-2 text-text")}>
      {children}
    </kbd>
  );
}

type Common = { me: string | undefined; app: string | undefined; onOpen: (r: Ref, from?: DOMRect) => void };

/** One open card. Each of its calls is a button, with the key that presses it. */
function OpenCard({ card, start, me, app = "The app", onOpen, send }: Common & { card: DecideCard; start: boolean; send: (call: Call, inputs: Inputs) => Promise<Pressed> }) {
  const lead = leadOf(card, me);
  const calls = [...(lead ? [lead] : []), ...card.alternates];
  const press = usePress(card.about[0], calls, send);
  const filling = press.filling;
  const sure = card.band === "likely";
  const outside = lead?.action.effect.reach === "outside" ? lead.action.effect : null;
  const opens = card.opens ?? card.about[0];
  const since = useRef(0);
  useEffect(() => {
    since.current = performance.now();
  }, []);
  // What each number presses, in the order of the buttons. With no call of the app's for this person, the first is Open it.
  const openIt = (from?: DOMRect) => (opens ? onOpen(opens, from) : undefined);
  const acts: { key: string; says: string; run: (from?: DOMRect) => void; opens?: true }[] = [
    ...(lead || !opens ? [] : [{ key: "open-it", says: "Open it", run: openIt, opens: true as const }]),
    ...calls.map((c) => ({ key: c.action.id + c.says, says: saysOn(card, lead, c), run: () => press.press(c) })),
  ];
  const off = press.busy || !!filling;
  useEffect(() =>
    listenFor((e) => {
      const act = acts[Number(e.key) - 1];
      if (!act) return false;
      if (!off && performance.now() - since.current > TOO_SOON) act.run();
      return true;
    }),
  );
  return (
    <Box tabIndex={-1} startHere={start} id={ONE_CARD} data-one-card={card.id} data-card={card.id} data-band={card.band} data-glide={card.id} className="relative gap-2 scroll-mt-3 outline-none">
      {card.about[0] ? <NoteSpot of={card.about[0]} /> : null}
      <header className="flex min-w-0 flex-wrap items-center gap-2">
        <Tag>{card.kind}</Tag>
        <span className="text-xs text-text-2 @max-wide:hidden">{madeBy(card, app)}</span>
      </header>
      <h3 className="m-0 font-display text-lg font-label wrap-anywhere" data-call="">
        {sure ? (lead ? lead.says : (card.waitsOn?.says ?? WAITS_ON_YOU)) : "Not sure. Pick one."}
      </h3>
      <p className="m-0 wrap-anywhere" data-situation="">
        <Said s={card.title} then="." />
      </p>
      <From card={card} />
      {sure && outside ? <Notice kind="outside">Outside effect: {outside.what}.</Notice> : null}
      {press.why ? <NotDone says={press.why} /> : null}
      {filling && card.about[0] ? (
        <ActionForm key={filling.action.id} action={filling.action} on={card.about[0]} busy={press.busy} opened={press.opened} noticed={sure && filling === lead} onSend={press.fill} onClose={press.close} />
      ) : (
        <div data-one-acts="" className="flex flex-wrap gap-2 pt-1 max-desk:grid">
          {acts.map((a, i) => (
            <Button
              key={a.key}
              // Where the app is not sure, no button looks like the answer. So it is on the page of cards.
              tone={sure && !i ? "primary" : "plain"}
              verb={sure && !i}
              disabled={press.busy}
              data-open-it={a.opens ? "" : undefined}
              aria-keyshortcuts={`${i + 1}`}
              className="text-left max-desk:justify-start"
              // The second click of a double click lands on the next card's button, and was never meant for it.
              onClick={(e: MouseEvent<HTMLElement>) => (e.detail > 1 ? undefined : a.run(e.currentTarget.getBoundingClientRect()))}
            >
              <Key on={sure && !i}>{`${i + 1}`}</Key>
              {a.says}
            </Button>
          ))}
        </div>
      )}
      <Work card={card} call={lead} onOpen={onOpen} from={false} />
    </Box>
  );
}

/** A card that is not open any more, or not yet again: what was done, what it waits for, or that it is off the list. */
function ShutCard({ card, stands, toWork, children }: { card: DecideCard; stands: Exclude<Stands, { is: "open" }>; toWork: () => void; children?: ReactNode }) {
  return (
    <Box tabIndex={-1} id={ONE_CARD} data-one-card={card.id} data-one-is={stands.is} data-glide={card.id} className="gap-2 scroll-mt-3 outline-none">
      <p className="m-0 wrap-anywhere text-text-2">
        <Said s={card.title} then="." />
      </p>
      <p className="m-0 flex flex-wrap items-center gap-2 text-sm">
        {stands.is === "done" ? <span aria-hidden="true">✓</span> : null}
        <span className="min-w-0 wrap-anywhere">{stands.is === "off" ? "This is off your list now." : <Said s={stands.says} />}</span>
        {stands.is === "waits" ? (
          <Button data-one-to-work="" className="py-0" onClick={toWork}>
            Go to it in the work
          </Button>
        ) : null}
        {children}
      </p>
    </Box>
  );
}

export type OneByOneProps = Common & {
  way: OneWay;
  /** The cards the page of cards would show now, in its order: what was done here while the app still sends it, and what is open. */
  cards: readonly DecideCard[];
  done: Readonly<Record<string, Sentence>>;
  waits: string | null;
  /** Row F5: the card to start with, the first open one of the Brief. */
  start: string | null;
  /** Row F11: where a person is, kept with the place. So a reload, and a press on the index, bring their card. */
  here: { at: string | null; set: (id: string | null) => void } | undefined;
  onCall: (card: DecideCard, call: Call, inputs?: Inputs) => Promise<Sentence | { refused: Sentence } | null>;
  decided: (card: string, says: Sentence) => void;
  /** Says which card is on the page, null at the end, or no name when it is all of them, so the list beside it shows where a person is. */
  shows: (id: string | null) => void;
};

/** A card's own thing, in a few words: the record it is about, or its title. */
const nameOf = (c: DecideCard | undefined): string => (c ? (c.about[0]?.label ?? textOf(c.title)).replace(/[.\s]*$/, ".") : "");

/** The card to begin with: where the person was, if it still waits. Outside the component, row P6. */
const startsAt = (was: string | null, isOpen: (id: string) => boolean, first: string | null): string | null => (was && isOpen(was) ? was : first);

export function OneByOne({ way, cards, done, waits, start, here, onCall, decided, shows, ...card }: OneByOneProps) {
  const [round, setRound] = useState<readonly DecideCard[]>(cards);
  const now = roundOf(round, cards);
  if (now !== round) setRound(now);
  const [did, setDid] = useState<Readonly<Record<string, Sentence>>>({});
  const [back, setBack] = useState<Readonly<Record<string, true>>>({});
  /** The last thing done here: its card, and the words beside Undo. */
  const [last, setLast] = useState<{ card: string; says: Sentence; undone?: true } | null>(null);
  const [notUndone, setNotUndone] = useState<Sentence | null>(null);
  const [busy, setBusy] = useState(false);
  const stands = (id: string): Stands => standsNow(id, cards.some((c) => c.id === id), { done, did, back, waits });
  const isOpen = (id: string) => stands(id).is === "open";
  const firstOpen = now.find((c) => isOpen(c.id))?.id ?? null;
  /** The card that is shown. Null is the end. */
  const [at, setAt] = useState<string | null>(startsAt(here?.at ?? null, isOpen, firstOpen));
  // A press on the index, or on words that were not sent, says where to be. So does what comes in when there was nothing.
  const [heard, setHeard] = useState(here?.at ?? null);
  const said = here?.at ?? null;
  if (said !== heard) {
    setHeard(said);
    if (said && now.some((c) => c.id === said)) setAt(said);
  }
  const shown = now.find((c) => c.id === at) ?? null;
  const index = shown ? now.indexOf(shown) : now.length;
  const open = now.filter((c) => isOpen(c.id) || stands(c.id).is === "waits");
  // "3 of 3, 2 left" read as two things that can't both be so. What was passed over is before this one, and the rest is after it.
  const passed = now.slice(0, index).filter((c) => open.includes(c)).length;
  const shownId = shown?.id ?? null;
  useEffect(() => shows(shownId), [shownId, shows]);

  /** Whether a press here has put a card, or the end, where the last one was. Nothing takes the focus as the page opens. */
  const moved = useRef(false);
  const is = shown ? stands(shown.id).is : "end";
  useEffect(() => {
    if (!moved.current) return;
    takeFocus();
    seeItsTop();
  }, [at, is]);
  const go = (id: string | null) => {
    moved.current = true;
    setAt(id);
    setHeard(id);
    here?.set(id);
  };
  const step = (by: 1 | -1) => {
    if (by === 1 && !shown) return;
    go(now[index + by]?.id ?? (by === 1 ? null : (now[0]?.id ?? null)));
  };
  // What an answer finds when it comes: the person may have gone on to another card while it was out.
  const latest = useRef<{ at: string | null; next: (id: string) => string | null; go: (id: string | null) => void }>({ at, next: () => null, go });
  useEffect(() => {
    latest.current = { at, next: (id) => nextOpen(now, id, isOpen), go };
  });
  const finished = (id: string, says: Sentence) => {
    setDid((m) => ({ ...m, [id]: says }));
    setBack((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== id)));
    setLast({ card: id, says });
    setNotUndone(null);
    const l = latest.current;
    if (l.at === id) l.go(l.next(id));
  };
  const send = async (c: DecideCard, call: Call, inputs: Inputs): Promise<Pressed> => {
    const r = await onCall(c, call, inputs);
    if (refusal(r)) return r.refused;
    if (!r) return ASKED_FIRST;
    decided(c.id, r);
    finished(c.id, r);
    return null;
  };
  // One that asked first is done once its yes is given, in the work. Then it goes on, as after any other.
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (waits) asked.current = waits;
    else if (asked.current) {
      const id = asked.current;
      asked.current = null;
      const says = done[id];
      if (says) finished(id, says);
    }
  });
  const undo = async (id: string) => {
    if (busy) return;
    setBusy(true);
    const why = await way.undo.run(id).catch((): Sentence => "It could not be undone. Try again.");
    setBusy(false);
    setNotUndone(why);
    if (why !== null) return;
    setDid((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== id)));
    setBack((m) => ({ ...m, [id]: true }));
    setLast({ card: id, says: UNDONE, undone: true });
    latest.current.go(id);
  };
  const canUndo = last && !last.undone && way.undo.can(last.card) ? last.card : null;
  useEffect(() =>
    listenFor((e) => {
      if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if ((e.key === "u" || e.key === "U") && canUndo) void undo(canUndo);
      else return false;
      return true;
    }),
  );

  if (!now.length) return null;
  const shownStands = shown ? stands(shown.id) : null;
  return (
    <section aria-label="One thing at a time" data-one-by-one="" className="grid gap-3">
      {/* Two lines on a phone, each with its room, so what was done never pushes the card a finger is over. */}
      <div className="flex min-h-[calc(var(--wx-space-5)+var(--wx-space-2))] flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-2 max-desk:grid">
        <span role="status" data-one-count="">
          {`${shown ? `${index + 1} of ${now.length}` : "The end"}${passed ? `, ${passed} passed over` : ""}`}
        </span>
        <span data-one-last="" className="flex min-w-0 flex-wrap items-center gap-2 text-text max-desk:min-h-[var(--wx-press-area)] max-desk:flex-nowrap">
          {last ? (
            <>
              {last.undone ? null : <span aria-hidden="true">✓</span>}
              <span role="status" className="min-w-0 wrap-anywhere">
                {/* It stands over the next card, so it says which thing it is about. */}
                <b className="font-label">{nameOf(now.find((c) => c.id === last.card))}</b> <Said s={last.says} />
              </span>
            </>
          ) : null}
          {canUndo ? (
            <Button tone="quiet" data-one-undo="" aria-keyshortcuts="u" disabled={busy} className="shrink-0 py-0" onClick={() => void undo(canUndo)}>
              <span className="underline">Undo</span>
              <Key>U</Key>
            </Button>
          ) : null}
        </span>
      </div>
      {notUndone ? <NotDone says={notUndone} /> : null}
      {shown && shownStands ? (
        shownStands.is === "open" ? (
          <OpenCard key={shown.id} card={shown} start={shown.id === start} send={(call, inputs) => send(shown, call, inputs)} {...card} />
        ) : (
          <ShutCard key={`${shown.id}.${shownStands.is}`} card={shown} stands={shownStands} toWork={way.toWork}>
            {shownStands.is === "done" && shown.id !== canUndo && way.undo.can(shown.id) ? (
              <Button tone="quiet" disabled={busy} className="py-0 underline" onClick={() => void undo(shown.id)}>
                Undo
              </Button>
            ) : null}
          </ShutCard>
        )
      ) : (
        <TheEnd left={open} onGo={go} />
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button tone="quiet" edge="start" data-one-back="" aria-keyshortcuts="ArrowLeft" disabled={index === 0} onClick={() => step(-1)}>
          <Key>←</Key>
          Back
        </Button>
        <Button tone="quiet" data-one-skip="" aria-keyshortcuts="ArrowRight" disabled={!shown} onClick={() => step(1)}>
          {shownStands && shownStands.is !== "open" ? "Next" : "Skip it"}
          <Key>→</Key>
        </Button>
        <Button tone="quiet" edge="end" data-one-off="" className="ml-auto" onClick={() => way.set(false)}>
          Show all the cards
        </Button>
      </div>
    </section>
  );
}

/** What is left is named, and each name goes to its card: cards of another kind may stand right under this one, and they are not it. */
function TheEnd({ left, onGo }: { left: readonly DecideCard[]; onGo: (id: string) => void }) {
  return (
    <Box tabIndex={-1} id={ONE_CARD} data-one-end="" className="gap-1 outline-none">
      <p className="m-0 font-label">{left.length ? `You passed over ${left.length === 1 ? "one" : left.length}. ${left.length === 1 ? "It is" : "They are"} still here.` : "That is all of them."}</p>
      {left.length ? (
        <ul aria-label="What is left" className="m-0 grid list-none gap-1 p-0">
          {left.map((c) => (
            <li key={c.id}>
              <Button tone="quiet" edge="start" data-one-rest={c.id} className="text-left wrap-anywhere" onClick={() => onGo(c.id)}>
                <span className="underline">{textOf(c.title)}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </Box>
  );
}
