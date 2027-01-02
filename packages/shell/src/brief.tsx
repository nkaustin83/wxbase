import { around, type Call, type Card, type Feed, type Line, type Ref, type Sentence, textOf } from "@wxbase/contracts";
import { Button, Card as Box, cx, Fold, FoldKeep, Notice, StartHere, Tag, Tip } from "@wxbase/ui";
import { type FocusEvent, type MouseEvent, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type BriefFilter, briefFilterNames, briefFilterOn, briefMatches, briefSort, type BriefThing, briefTypes, NAMED_TYPE, noBriefFilter } from "./brief-filter";
import { type Calm, calmly, inPlace, keepPressed, keepSpot, type Left, leftWith, type PressedAt, pressedAt, UNDONE, withLeft } from "./calm";
import { type DecideCard, leadOf, madeBy, ONE_CARD, type OneWay, refusal, WAITS_ON_YOU, Work } from "./card-parts";
import { EndsTogether } from "./ends-together";
import { BriefFrame, type BriefOnly } from "./layouts";
import { ActionForm, ASKED_FIRST, type Inputs, NotDone, type Pressed, usePress } from "./form";
import { glider } from "./glide";
import { Mention, Said } from "./mention";
import { moreRef } from "./more-right";
import { NoteSpot } from "./notes";
import { useNoOne } from "./no-one";
import { OneAtATime } from "./one-late";
import { Sentences, Whole } from "./sentences";
import { NoteLine, type PlaceNote } from "./settings-pages";
import { useStripWay } from "./strip";
import { LineWords, saidBy } from "./talk";

// The Brief. Step 1.7. Rows F1 to F10, S12, A1, A5, and J3.
// The feed is the main surface. Decisions come first, each leading with its call. Then one folded section for
// what was filed for you, and one for what needs nothing from you. Then the end, which says so.

export type FiledCard = Extract<Card, { section: "filed" }>;
type NothingCard = Extract<Card, { section: "nothing" }>;

/** What a person has done on the Brief: decided, set aside for later, unfiled, or put first. Kept by the page that shows it. */
export type BriefMarks = {
  /** Each card's receipt. Row S21: a record it names is a mention. */
  done: Readonly<Record<string, Sentence>>;
  later: Readonly<Record<string, true>>;
  unfiled: Readonly<Record<string, true>>;
  /** Row F9, from step 1.19: the one decision a person put first with Do this first. One card at a time. */
  first: string | null;
  /** Step 1.76, row S8: what each card marked Done asked of the person then, and when. See brief-marks.ts. */
  asked: Readonly<Record<string, Asked>>;
  /** Step 1.76: a card that came back open because what it asks changed since its Done. It says so until it is done again. */
  changed: Readonly<Record<string, true>>;
};
/** What a card asked when it was marked Done: askOf(card), and the time of the Done. */
export type Asked = { ask: string; at: string };
export const noMarks: BriefMarks = { done: {}, later: {}, unfiled: {}, first: null, asked: {}, changed: {} };

/**
 * Step 1.76, row S8. Nate's pick on kept-done-changed, Dec 21: "It comes back open when what it asks of you changes". A card
 * that came back open says so.
 */
const CHANGED = "Changed since you marked it done.";
/** Done's receipt. Its Undo only takes the mark away. One for a call that ran goes through the app. */
const MARKED_DONE = "Marked done by you.";
/** Row S10: the Brief's presses, kept on the device. back is Put it back, and undo is Undo on Done. */
export type BriefUse = "first" | "later" | "done" | "back" | "undo";
const without = <T,>(r: Readonly<Record<string, T>>, id: string): Record<string, T> => Object.fromEntries(Object.entries(r).filter(([k]) => k !== id));

/** Row F7: the count is decisions still to make. Cards that need nothing do not add to it, and neither do filed ones. */
export const briefCount = (feed: Feed, marks: BriefMarks): number => feed.cards.filter((c) => c.section === "decide" && !marks.done[c.id]).length;

/** A line's place in the marks, beside the cards'. Row S7e: Later and Done work on a line as they do on a card. */
export const lineMark = (l: Pick<Line, "id">) => `line:${l.id}`;
/**
 * Row S7e, with row L4: a line that names you counts, as everything that needs you, until it is answered in its
 * channel or Done is pressed on it. Nate's answer, Dec 5. The app drops an answered one. Later keeps it in the count.
 */
export const namedCount = (lines: readonly Line[], marks: BriefMarks): number => lines.filter((l) => !marks.done[lineMark(l)]).length;

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const whole = new Intl.NumberFormat("en");
/** A small count in words, the way a person says it. Past ten, in figures. */
export const countWords = (n: number): string => WORDS[n] ?? whole.format(n);
/**
 * Step 1.82, row J5: what the fold of quiet cards says it holds: the ones that need nothing from you, and the ones you have
 * seen. A part with none in it is left out, so the words and the cards inside always agree.
 */
export const nothingWords = (left: number, seen: number): string =>
  [left ? `${countWords(left)} ${left === 1 ? "thing needs" : "things need"} nothing from you.` : null, seen ? `${countWords(seen)} seen by you.` : null].filter(Boolean).join(" ");

/**
 * Step 1.93, row F6, Nate's pick on brief-not-read, Dec 22: "Say it is only what could be read, and keep my marks". With a
 * source the app could not read, the Brief does not know that there is nothing, so its line and its ending say what they know.
 */
export const quietWords = (someLeft: boolean, notRead: boolean): string =>
  someLeft ? (notRead ? "No decisions left in what I could read." : "No decisions left.") : notRead ? "Nothing needs you in what I could read." : "Nothing needs you right now.";
export const endWords = (notRead: boolean): string => (notRead ? "That is all I could read." : "That is all of it.");

export type BriefProps = {
  feed: Feed;
  /** Step 2.50: the app's name, for a card the app made by itself. */
  app?: string | undefined;
  marks: BriefMarks;
  /** Step 1.35, row S16: in Split, the Brief shows the feed or the index, with a switch. */
  split?: BriefOnly | undefined;
  /** Takes a change to the marks, so two calls that finish together both land. */
  setMarks: (change: (m: BriefMarks) => BriefMarks) => void;
  /**
   * Row A1: the Brief is prepared by the agent. What it checked, in a few words, like "the item list". Step 1.54, Lines'
   * door 12: null leaves it out, and the hello says its line alone, like "Nothing needs you right now."
   */
  checked: string | null;
  greeting: string;
  /** The time of the last check, said for a person, like 9:41. */
  lastChecked: string;
  /** Row A5: when a source is stale, what to say about it, in the open. */
  stale: string | null;
  /** Step 2.14: the app's own line over the feed, with one button if it has one. */
  note?: PlaceNote | undefined;
  /** Step 2.24: a line over it all, like the offer of the last place. */
  above?: ReactNode;
  /**
   * Do a call. It goes through the seam, and comes back as the words of a receipt. Step 2.22: or as the words of a refusal, and
   * then the card stays, with no tick, and says them. Or as null, when what was pressed waits elsewhere and says so by itself.
   * `inputs` is what a person filled in first, when the call's action has a form.
   */
  onCall: (card: Card, call: Call, inputs?: Inputs) => Promise<Sentence | { refused: Sentence } | null>;
  /** Step 2.22: the card whose call asked first and waits for a yes in the work. Its receipt has no tick, since nothing is done. */
  waits?: string | null | undefined;
  /**
   * Step 1.101, row J3: Undo on a filed card. It takes back what was done, and comes back null once it has. When it could
   * not, it comes back as the words that say why, and the card stays filed.
   */
  onUnfile: (card: FiledCard) => Promise<Sentence | null>;
  onAsk: (card: Card) => void;
  /** The plus on a card puts what it is about in the tray. From the planning doc's keys: plus on any card adds to the tray. */
  tray: { has: (card: Card) => boolean; toggle: (card: Card) => void };
  /** Row S7a: pin what a card is about to the rail. Its words are what it does now. */
  pin?: { has: (card: Card) => boolean; toggle: (card: Card) => void } | undefined;
  /** Row S5: a row opens what it names. Floats come at step 1.10. */
  onOpen: (r: Ref, from?: DOMRect) => void;
  /** Row F1: the id of the person looking. A card that waits on them leads with Open it, or the app's call for them. */
  me?: string | undefined;
  /**
   * Row S7e: the lines that name this person, from the app. Each one opens its channel to answer it. gone: its record
   * is gone, so its channel is read only, and only Done takes it off.
   */
  named?: { lines: readonly Line[]; answer: (l: Line, from?: DOMRect) => void; gone: (l: Line) => boolean; thread?: (l: Line) => string | null } | undefined;
  /**
   * Row F11: where a person is, by the id of the card or line they clicked. The page keeps it with the place, row S20.
   * A line that names you is lineMark(line).
   */
  here?: { at: string | null; set: (id: string | null) => void } | undefined;
  /** Row S10: each press of Do this first, Later, Done, Put it back, and Undo, for the page to keep on the device. */
  use?: ((did: BriefUse, what: { card: Card } | { line: Line }) => void) | undefined;
  /**
   * Step 1.25, row F9: the person's filter and sort, kept by the page for the visit, as Later and Done are. The filter
   * icon's menu changes it. The page says what it hides, with Clear.
   */
  filter?: { value: BriefFilter; set: (f: BriefFilter) => void } | undefined;
  /** Step 2.13: the cards that stay where they are while a new feed comes in, and a way to let them take the app's order. */
  calm?: { now: Calm | null; drop: () => void } | undefined;
  /**
   * Nate's pick on card-undo, Jan 1, 2027: Undo for what a card's call did, on the line that says so. Left out, only Done has it there, and
   * the way back from a call is in the work.
   */
  undo?: OneWay["undo"] | undefined;
  /**
   * Step 2.65, item 102: one thing at a time, in place of the page of cards, in an app that offers it. The person's own choice, kept by
   * the page, and Undo for what a call did. Left out, the Brief is the page of cards, and says nothing of the other way.
   */
  one?: OneWay | undefined;
};

/** Step 1.95, row S16: the button with a box that starts a row that hangs, .wx-hang, steps back in to where the rest starts. */
const STEPS_IN = "ml-[calc(var(--wx-space-3)+var(--wx-line))]";

/**
 * Row S7a: a card's pin. It sits in the card's top line, so the row of verbs keeps its width, row S16. Nate's pick of
 * Dec 7 for row R7: "Build it now, kept on the device". A phone's pins are tabs in its top row, so it pins too.
 */
function Pin({ card, pin }: { card: Card; pin: BriefProps["pin"] }) {
  if (!pin) return null;
  return (
    <Button tone="quiet" edge="end" data-pin-toggle="" data-menu-item="" className="ml-auto" onClick={() => pin.toggle(card)}>
      {pin.has(card) ? "Unpin from the rail" : "Pin to the rail"}
    </Button>
  );
}

/**
 * What a card's own row can do beside its verb, rows F9 and F10. Each is there or not, by the card's state: no Do this
 * first on the outlined card or on one set aside, and no Later on one set aside, whose way back is Put it back.
 */
/**
 * Nate's pick on done-finish, Jan 1, 2027: a card's own verb may finish the job, and Done stands beside it. So Done says what it does where it
 * is pointed at, or reached by the keyboard.
 */
const DONE_SAYS = "Takes this off your list. The job stays open.";
type Acts = { first?: (() => void) | undefined; later?: (() => void) | undefined; done?: (() => void) | undefined };

function Footer({ card, acts, onAsk, tray, children }: { card: Card; acts: Acts; onAsk: (c: Card) => void; tray: BriefProps["tray"]; children?: ReactNode }) {
  const noOne = useNoOne();
  return (
    // Step 2.22: a row too narrow for its buttons takes a second line. It never did on a wide stage, so they were squeezed.
    <footer className="wx-hang flex flex-wrap items-center gap-2 pt-1">
      {children}
      <EndsTogether
        rest={[
          <Button key="ask" tone="quiet" onClick={(e) => (noOne ? noOne.tell(e.currentTarget) : onAsk(card))}>
            Ask
          </Button>,
          // Nate, Dec 5: "A worded button beside Later. The row reads Ask, Do this first, Later, Done." Row F10.
          acts.first ? (
            <Button key="first" tone="quiet" data-first="" onClick={acts.first}>
              Do this first
            </Button>
          ) : null,
          acts.later ? (
            <Button key="later" tone="quiet" onClick={acts.later}>
              Later
            </Button>
          ) : null,
          acts.done ? (
            <Tip key="done" says={DONE_SAYS}>
              <Button tone="quiet" aria-description={DONE_SAYS} onClick={acts.done}>
                Done
              </Button>
            </Tip>
          ) : null,
        ]}
        end={
          // Nate, Dec 4: "The plus on a card has no words. It adds the card to the tray. Say so on the screen."
          // Its words are what it does now, so there is no pressed state to guess at.
          <Button tone="quiet" edge="end" data-tray-toggle="" data-menu-item="" className="ml-auto" onClick={() => tray.toggle(card)}>
            {tray.has(card) ? "Take out of the tray" : "Add to the tray"}
          </Button>
        }
      />
    </footer>
  );
}

/**
 * A card or a line once it is done. Nate's answer on later-done-back, Dec 6: "Done gets Undo, as a filed card has". And his pick on
 * card-undo, Jan 1, 2027: so has what a call did, where the app can take it back. That one is asked of the app, and it may say no.
 */
function Receipt({ id, says, undo, gone = false, waits = false }: { id: string; says: Sentence; undo?: (() => void | Promise<Sentence | null>) | undefined; gone?: boolean; waits?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<Sentence | null>(null);
  const press = async () => {
    setBusy(true);
    setWhy((await undo?.()) ?? null);
    setBusy(false);
  };
  return (
    <p id={`card-${id}`} data-card={id} data-receipt="" data-glide={id} className="m-0 flex scroll-mt-3 items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm text-text-2">
      {/* Step 2.22: one that waits for a yes is not done, so it has no tick. */}
      {waits || says === UNDONE ? null : (
        <span aria-hidden="true" className={cx(why && "self-start")}>
          ✓
        </span>
      )}
      <span className="min-w-0 flex-1 wrap-anywhere">
        <Said s={says} />
        {why ? (
          <span role="alert" data-undo-why="" className="block text-attn">
            <Said s={why} />
          </span>
        ) : null}
      </span>
      {undo ? (
        <Button tone="quiet" edge="end" data-undo="" disabled={gone || busy} className={cx(gone && "invisible")} onClick={() => void press()}>
          Undo
        </Button>
      ) : null}
    </p>
  );
}

/**
 * Rows F9 and F10: a card put first, or set aside, says so, with its way back. Nate's answer on later-done-back: "A card
 * set aside gets Put it back, as a card put first has".
 */
function Aside({ says, back }: { says: string; back: () => void }) {
  return (
    <p data-aside="" className="m-0 flex flex-wrap items-center gap-x-2 text-xs text-text-2">
      <span>
        <Sentences words={says} />
      </span>
      <Button tone="quiet" data-put-back="" onClick={back}>
        Put it back
      </Button>
    </p>
  );
}

/**
 * Row F11: a click on a card's body says where a person is. A click on a button, a fold, a mention, or a link does not,
 * and neither does choosing words to copy. Outside the component, so both compilers leave it as written, row P6.
 */
const bodyClick = (e: MouseEvent<HTMLElement>): boolean => !(e.target as Element).closest("button, a, input, textarea, select, summary, label, [role=button], [role=link]") && !window.getSelection()?.toString();
/** Row F11, Nate's answer on here-keys: "It follows the keyboard". Focus a mouse gives does not move it. */
const keyFocus = (e: FocusEvent<HTMLElement>): boolean => (e.target as Element).matches(":focus-visible");

/**
 * Step 2.13: the app took a card off the list while a person had it in view. Its buttons keep their room, so nothing under it moves, and
 * no press meant for one of them lands on another card. These words stand in their place.
 */
const OFF_LIST = "This is off your list now.";
function Buttons({ gone, children }: { gone: boolean; children: ReactNode }) {
  if (!gone) return children;
  return (
    <div data-off-list="" className="grid grid-cols-[minmax(0,1fr)] *:col-start-1 *:row-start-1">
      <div inert className="invisible grid gap-1">
        {children}
      </div>
      <p role="status" className="m-0 self-center text-sm text-text-2">
        {OFF_LIST}
      </p>
    </div>
  );
}

/** What the Brief hands each card and line it draws: where it stands, and what each of its buttons does. */
type CardState = {
  /** Row F5: the outlined card, the first open decision. */
  current: boolean;
  moved: boolean;
  /** Row F11: the ring that says where a person is. Not on the outlined card, which already says where to start. */
  ringed: boolean;
  done: Sentence | undefined;
  /** Step 1.76, Nate's pick on kept-done-changed, Dec 21: it says "Changed since you marked it done". */
  changed: boolean;
  later: boolean;
  first: boolean;
  canFirst: boolean;
  /** Step 2.13: the app no longer sends it. It stays while it is in view. */
  gone: boolean;
  /** Step 2.22: its call asked first, and waits for a yes in the work. */
  waits: boolean;
  /** What its call did can be taken back. */
  takes: boolean;
  acts: { first: () => void; later: () => void; done: () => void; back: () => void; undo: () => void; takeBack: () => Promise<Sentence | null>; decided: (says: Sentence) => void; here: () => void };
};

function Decision(props: { card: DecideCard; s: CardState } & Pick<BriefProps, "onCall" | "onAsk" | "onOpen" | "tray" | "pin" | "me" | "app">) {
  const { card, s, onCall, onAsk, onOpen, tray, pin, me, app = "The app" } = props;
  // Step 2.50: where nothing can answer, Something else stays, and says so when pressed.
  const noOne = useNoOne();
  const { current, moved } = s;
  // Step 2.22: only what the app says was done takes the card off. A refusal took it off too, with a tick, and it stayed so.
  const send = async (call: Call, inputs: Inputs): Promise<Pressed> => {
    const r = await onCall(card, call, inputs);
    if (refusal(r)) return r.refused;
    if (!r) return ASKED_FIRST;
    s.acts.decided(r);
    return null;
  };
  const calls = [...(card.waitsOn?.call ? [card.waitsOn.call] : []), card.call, ...card.alternates];
  const press = usePress(card.about[0], calls, send);
  // A card the app no longer sends has no Done to take back. What a call did is there to take back either way: then the app sends it again.
  if (s.done) return <Receipt id={card.id} says={s.done} undo={s.takes ? s.acts.takeBack : s.done === MARKED_DONE ? s.acts.undo : undefined} gone={s.gone && !s.takes} waits={s.waits} />;
  const off = press.busy || s.gone;
  const filling = press.filling;
  const lead = leadOf(card, me);
  const openIt = (e: MouseEvent<HTMLElement>) => {
    const to = card.opens ?? card.about[0];
    if (to) onOpen(to, e.currentTarget.getBoundingClientRect());
  };
  const openButton = (
    <Button key="open-it" data-open-it="" disabled={off} onClick={openIt}>
      Open it
    </Button>
  );
  const sure = card.band === "likely";
  const outside = lead?.action.effect.reach === "outside" ? lead.action.effect : null;
  const by = madeBy(card, app);
  return (
    <Box
      startHere={current}
      id={`card-${card.id}`}
      data-card={card.id}
      data-band={card.band}
      data-glide={card.id}
      data-current={current ? "" : undefined}
      data-later={s.later ? "" : undefined}
      data-put-first={s.first ? "" : undefined}
      data-here={s.ringed ? "" : undefined}
      data-menu-target={textOf(card.title)}
      onClick={(e) => (bodyClick(e) ? s.acts.here() : undefined)}
      onFocus={(e) => (keyFocus(e) ? s.acts.here() : undefined)}
      className={cx("relative scroll-mt-3", s.ringed && "wx-show-focus")}
    >
      {/* Row S28: a note on the card's record shows at the card's corner. */}
      {card.about[0] ? <NoteSpot of={card.about[0]} /> : null}
      <header className="flex min-w-0 flex-wrap items-center gap-2">
        {current ? <StartHere next={moved} /> : null}
        <Tag>{card.kind}</Tag>
        {s.changed ? (
          <span data-changed="" className="text-xs text-text-2">
            {CHANGED}
          </span>
        ) : null}
        <span className="text-xs text-text-2 @max-wide:hidden">{by}</span>
        <Pin card={card} pin={pin} />
      </header>
      <h3 className="m-0 font-display text-md font-label wrap-anywhere" data-call="">
        {sure ? (lead ? lead.says : (card.waitsOn?.says ?? WAITS_ON_YOU)) : "Not sure. Pick one."}
      </h3>
      <p className="m-0 text-sm text-text-2 wrap-anywhere" data-situation="">
        <Said s={card.title} then="." />
      </p>
      {sure && outside ? <Notice kind="outside">Outside effect: {outside.what}.</Notice> : null}
      {sure ? null : (
        <div className="grid gap-2 pt-1 @wide:flex @wide:flex-wrap" data-short-list="">
          {lead ? null : openButton}
          {[...(lead ? [lead] : []), ...card.alternates].map((c) => (
            <Button key={c.action.id + c.says} disabled={off} onClick={() => press.press(c)}>
              {c.says}
            </Button>
          ))}
          <Button tone="quiet" onClick={(e) => (noOne ? noOne.tell(e.currentTarget) : onAsk(card))}>
            Something else
          </Button>
        </div>
      )}
      {sure && card.alternates.length ? (
        <Fold label="Not this?" openLabel="Keep this call" keep={`${card.id}.alternates`}>
          <div className="grid gap-2 pt-1 @wide:flex @wide:flex-wrap">
            {card.alternates.map((c) => (
              <Button key={c.action.id + c.says} disabled={off} onClick={() => press.press(c)}>
                {c.says}
              </Button>
            ))}
            <Button tone="quiet" onClick={(e) => (noOne ? noOne.tell(e.currentTarget) : onAsk(card))}>
              Something else
            </Button>
          </div>
        </Fold>
      ) : null}
      <Work card={card} call={lead} onOpen={onOpen} />
      {/* Row S16, Nate on Dec 5: "On a desktop, the narrow form keeps the verb at its own width. Full width is for touch." */}
      {press.why ? <NotDone says={press.why} /> : null}
      <Buttons gone={s.gone}>
      {/* Step 2.22: the fields stand where the buttons were, so a second press lands on a field and never on the verb. */}
      {filling && card.about[0] ? (
        <ActionForm key={filling.action.id} action={filling.action} on={card.about[0]} busy={press.busy} opened={press.opened} noticed={sure && filling === lead} onSend={press.fill} onClose={press.close} />
      ) : (
      <Footer card={card} acts={{ first: s.canFirst ? s.acts.first : undefined, later: s.later ? undefined : s.acts.later, done: s.acts.done }} onAsk={onAsk} tray={tray}>
        {sure && lead ? (
          <Button tone="primary" verb disabled={press.busy} className={cx(STEPS_IN, "@max-wide:pointer-coarse:w-full")} onClick={() => press.press(lead)}>
            {lead.action.verb}
          </Button>
        ) : sure ? (
          <Button tone="primary" verb data-open-it="" className={cx(STEPS_IN, "@max-wide:pointer-coarse:w-full")} onClick={openIt}>
            Open it
          </Button>
        ) : null}
      </Footer>
      )}
      {/* Nate, Dec 5: the card says "First by you." with Put it back. Row F10. */}
      {s.first ? <Aside says="First by you." back={s.acts.back} /> : null}
      {/* Row F9, from his notes on f9-words: "the card says it was set aside". */}
      {s.later ? <Aside says="Set aside for later. It still counts until you decide it or mark it done." back={s.acts.back} /> : null}
      </Buttons>
    </Box>
  );
}

function Nothing(props: { card: NothingCard; ringed: boolean; gone: boolean; onHere: () => void } & Pick<BriefProps, "marks" | "setMarks" | "onAsk" | "onOpen" | "tray" | "pin">) {
  const { card, ringed, gone, onHere, marks, setMarks, onAsk, onOpen, tray, pin } = props;
  const done = marks.done[card.id];
  if (done) return <Receipt id={card.id} says={done} />;
  return (
    <Box
      id={`card-${card.id}`}
      data-card={card.id}
      data-band="nothing"
      data-glide={card.id}
      data-here={ringed ? "" : undefined}
      data-menu-target={textOf(card.title)}
      onClick={(e) => (bodyClick(e) ? onHere() : undefined)}
      onFocus={(e) => (keyFocus(e) ? onHere() : undefined)}
      className={cx("relative scroll-mt-3", ringed && "wx-show-focus")}
    >
      {card.about[0] ? <NoteSpot of={card.about[0]} /> : null}
      <header className="flex min-w-0 flex-wrap items-center gap-2">
        <Tag>{card.kind}</Tag>
        <Pin card={card} pin={pin} />
      </header>
      <h3 className="m-0 font-display text-md font-label wrap-anywhere" data-call="">
        Nothing to do. <Said s={card.title} then="." />
      </h3>
      <Work card={card} call={null} onOpen={onOpen} />
      <Buttons gone={gone}>
      <Footer card={card} acts={{}} onAsk={onAsk} tray={tray}>
        <Button className={STEPS_IN} onClick={() => setMarks((m) => ({ ...m, done: { ...m.done, [card.id]: around("Seen by you. ", card.title, ".") } }))}>Got it</Button>
      </Footer>
      </Buttons>
    </Box>
  );
}

/** Step 1.101: what a filed row says once it is undone. The decision is named only when it is there. */
const UNFILED = "Unfiled by you.";
const NOT_UNDONE = "It could not be undone. Try again.";

function FiledRow({ card, undone, asks, gone, onUndo }: { card: FiledCard; undone: boolean; asks: boolean; gone: boolean; onUndo: BriefProps["onUnfile"] }) {
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<Sentence | null>(null);
  const off = gone && !undone;
  const undo = async () => {
    setBusy(true);
    setWhy(await onUndo(card).catch(() => NOT_UNDONE));
    setBusy(false);
  };
  return (
    <li data-filed={card.id} data-unfiled={undone ? "" : undefined} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-border py-2 text-sm last:border-b-0">
      <span className="grid min-w-0 wrap-anywhere">
        <b className="font-label">
          <Said s={card.title} />
        </b>
        {/* Step 2.13: off the list, its words keep their room as a card's buttons do. */}
        <span role="status" className="grid text-text-2 *:col-start-1 *:row-start-1">
          <span className={cx(off && "invisible")}>{undone ? `${UNFILED}${asks ? " It is back as a decision." : ""}` : `Filed: ${card.call.says}`}</span>
          {off ? <span data-off-list="">{OFF_LIST}</span> : null}
        </span>
        {why && !undone ? (
          <span role="alert" data-unfile-why="" className="text-attn">
            <Said s={why} />
          </span>
        ) : null}
      </span>
      {undone ? null : (
        <Button tone="quiet" edge="end" disabled={busy || off} className={cx(off && "invisible")} onClick={() => void undo()}>
          Undo
        </Button>
      )}
    </li>
  );
}

const when = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/** The lines that name this person, or none. Outside the component, so both compilers leave it as written, row P6. */
const linesOf = (named: BriefProps["named"]): readonly Line[] => named?.lines ?? [];
/** The thread a line is in, by its title, or null for a record's channel. Outside the component, row P6. */
const threadName = (named: BriefProps["named"], l: Line): string | null => named?.thread?.(l) ?? null;

/** A line that names you, as the Brief shows it: who, on what, and its words. Answer it, set it aside, or mark it done. */
function NamedLine({ line, gone, thread, s, answer }: { line: Line; gone: boolean; thread: string | null; s: CardState; answer: (l: Line, from?: DOMRect) => void }) {
  const k = lineMark(line);
  // Nate's note on later-done-back: "The same on a line that names me, for Done and for Later. One Later, one way back."
  if (s.done) return <Receipt id={k} says={s.done} undo={s.done === MARKED_DONE ? s.acts.undo : undefined} />;
  const on = "record" in line.to ? line.to.record : null;
  const later = s.later;
  return (
    <Box
      id={`card-${k}`}
      data-named-line={line.id}
      data-glide={k}
      data-later={later ? "" : undefined}
      data-here={s.ringed ? "" : undefined}
      data-menu-target={`A line by ${saidBy(line.by)}`}
      onClick={(e) => (bodyClick(e) ? s.acts.here() : undefined)}
      onFocus={(e) => (keyFocus(e) ? s.acts.here() : undefined)}
      className={cx("relative scroll-mt-3", s.ringed && "wx-show-focus")}
    >
      <p className="m-0 text-sm text-text-2 wrap-anywhere">
        <Whole>
          {saidBy(line.by)} named you
          {on ? (
            <>
              , on{" "}
              <Mention to={on} mark=".">
                {on.label}
              </Mention>
            </>
          ) : thread ? (
            `, in the thread ${thread}.`
          ) : (
            "."
          )}
        </Whole>{" "}
        <Whole>
          <time dateTime={line.at}>{when.format(new Date(line.at))}</time>.
        </Whole>
        {gone ? " " : null}
        {gone ? <Whole>Its record is gone, so its channel is read only.</Whole> : null}
      </p>
      <p className="m-0 wrap-anywhere" data-named-words="">
        {line.words !== undefined ? <LineWords words={line.words} names={line.names} /> : null}
      </p>
      <footer className="wx-hang flex flex-wrap items-center gap-2 pt-1">
        <Button data-menu-item="" className={STEPS_IN} onClick={(e) => answer(line, e.currentTarget.getBoundingClientRect())}>
          {gone ? "Open its channel" : "Answer in its channel"}
        </Button>
        {later ? null : (
          <Button tone="quiet" data-menu-item="" onClick={s.acts.later}>
            Later
          </Button>
        )}
        <Button tone="quiet" data-menu-item="" onClick={s.acts.done}>
          Done
        </Button>
      </footer>
      {later ? <Aside says="Set aside for later. It still counts until you answer it or mark it done." back={s.acts.back} /> : null}
    </Box>
  );
}

const stageEl = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-region="stage"]');
/**
 * Step 1.24, row F11: in a strip that scrolls sideways, the first card in view stays in sight. It moves only as the page
 * does, never on its own. Outside the component, so both compilers leave it as written, row P6.
 */
function keepInSight(ol: HTMLOListElement | null) {
  if (!ol || !["auto", "scroll"].includes(getComputedStyle(ol).overflowX)) return;
  const first = ol.querySelector<HTMLElement>("[data-in-view]");
  if (!first) return;
  const a = ol.getBoundingClientRect();
  const b = first.getBoundingClientRect();
  if (b.left < a.left || b.right > a.right) ol.scrollLeft += b.left - a.left - Number.parseFloat(getComputedStyle(ol).paddingLeft || "0") - 4;
}

/** Row F11: a card counts as in view when two fifths of it shows, or it fills two fifths of the screen. */
const IN_VIEW = 0.4;
const seenNow = (e: IntersectionObserverEntry): boolean => e.isIntersecting && (e.intersectionRatio >= IN_VIEW || (!!e.rootBounds && e.intersectionRect.height >= e.rootBounds.height * IN_VIEW));
/** Row F11: what a line that names you is called in the list. */
export const lineTitle = (l: Line, thread: string | null): string => `${saidBy(l.by)} named you${"record" in l.to ? `, on ${l.to.record.label}` : thread ? `, in the thread ${thread}` : ""}`;

/** The Brief: the feed and its index. Rows F1 to F10. */
export function Brief(props: BriefProps) {
  const { feed, setMarks, checked, greeting, lastChecked, stale, note, above, onCall, onUnfile, onAsk, onOpen, tray, pin, named, here, use, me, filter, app } = props;
  // Step 2.13: what stays where it is, while a person has it in view. With nothing to hold, this is the feed as it came.
  const calm = props.calm?.now ?? null;
  const drop = props.calm?.drop;
  // Step 2.67: and the line of what was done here, though the app no longer sends its card.
  const { undo } = props;
  const can = (card: string) => !!undo?.can(card);
  const [left, setLeft] = useState<readonly Left[]>([]);
  const nowLeft = leftWith(left, feed, props.marks.done, can);
  if (nowLeft !== left) setLeft(nowLeft);
  const { cards, gone, marks } = withLeft(calmly(feed, props.marks, calm), feed, nowLeft, props.marks.done, can);
  const still = (c: Card) => !gone.has(c.id);
  // Step 1.24: the filed fold can be opened from its pill in the strip, so the Brief holds it, and the place keeps it.
  // Step 1.25: so can Later's own fold.
  const memory = useContext(FoldKeep);
  const [filedOpen, setFiledOpen] = useState(() => memory?.isOpen("filed") ?? false);
  const [laterOpen, setLaterOpen] = useState(() => memory?.isOpen("later") ?? false);
  // Step 1.101: this one was not kept, so it came back shut where the other two came back open.
  const [nothingOpen, setNothingOpen] = useState(() => memory?.isOpen("nothing") ?? false);
  // Step 1.24, row F11: how the strip shows the index, from the person's settings. Nate on Dec 7: "strip, count
  // (current), none."
  const way = useStripWay();
  // Row F9: the app's order. No sort, no filter. One card a person put first goes first, and Later sends a card after
  // the rest of its kind. The card put first stays first through a new feed while it is still in it.
  const decisions = cards.filter((c): c is DecideCard => c.section === "decide");
  // Step 1.101, row J3: a card a person undid here stays in its list for the visit, and says so. The feed holds it no more.
  const [taken, setTaken] = useState<readonly FiledCard[]>([]);
  const filedNow = cards.filter((c): c is FiledCard => c.section === "filed");
  const filed = inPlace([...filedNow, ...taken.filter((t) => !filedNow.some((c) => c.id === t.id))].sort((a, b) => a.rank - b.rank), (c) => c.id, calm);
  const isTaken = (c: FiledCard) => taken.some((t) => t.id === c.id && t.line === c.line);
  const unfile = async (card: FiledCard) => {
    const why = await onUnfile(card);
    if (why === null) setTaken((now) => [...now.filter((t) => t.id !== card.id), card]);
    return why;
  };
  const nothing = inPlace(cards.filter((c): c is NothingCard => c.section === "nothing"), (c) => c.id, calm);
  const pending = decisions.filter((c) => still(c) && !marks.done[c.id]);
  const firstId = marks.first && pending.some((c) => c.id === marks.first && !marks.later[c.id]) ? marks.first : null;
  const shown = [...decisions.filter((c) => c.id === firstId), ...decisions.filter((c) => c.id !== firstId && !marks.later[c.id]), ...decisions.filter((c) => c.id !== firstId && marks.later[c.id])];
  const waiting = shown.filter((c) => still(c) && !marks.done[c.id] && !marks.later[c.id]);
  // Row S7e: lines that name you, waiting ones first. Later keeps one in the count and moves it after the rest.
  const lines = linesOf(named);
  const namedOpen = namedCount(lines, marks);
  const namedOrder = [...lines.filter((l) => !marks.later[lineMark(l)]), ...lines.filter((l) => marks.later[lineMark(l)])];
  const laterCount = pending.filter((c) => marks.later[c.id]).length + lines.filter((l) => marks.later[lineMark(l)] && !marks.done[lineMark(l)]).length;
  const nothingLeft = nothing.filter((c) => still(c) && !marks.done[c.id]).length;
  // Row F5: exactly one card is outlined, the first open decision, which can be the one put first. Once anything
  // moves, it reads Next.
  // Step 2.13: while it is in view it stays the one, though a new card goes before it.
  const current = (waiting.find((c) => c.id === calm?.start) ?? waiting[0])?.id ?? null;
  const moved = decisions.some((c) => marks.done[c.id] || marks.later[c.id]);

  // Step 1.25, row F9: the person's filter and sort. Nate's pick, Dec 7: "Filter and sort, as sketched". The app's order
  // stays under them, and so does the outline, row F5: a sort moves the app's pick, never the outline, and a filter that
  // hides the pick leaves no card outlined. Later's own fold, from his walk of step 1.20: "When a card is moved to
  // "later" it needs it's own sub section that is subtly called out and foldable".
  const f = filter?.value ?? noBriefFilter;
  const types = briefTypes(decisions, lines);
  const statusOf = (id: string): BriefThing["status"] => (marks.done[id] && id !== props.waits ? "done" : marks.later[id] ? "later" : "open");
  const cardThing = (c: DecideCard): BriefThing => ({ type: c.kind, since: c.since, status: statusOf(c.id) });
  const lineThing = (l: Line): BriefThing => ({ type: NAMED_TYPE, since: l.at, status: statusOf(lineMark(l)) });
  const cardShows = (c: DecideCard) => briefMatches(f, cardThing(c), feed.asOf);
  const lineShows = (l: Line) => briefMatches(f, lineThing(l), feed.asOf);
  const mainCards = inPlace(briefSort(shown.filter((c) => !marks.later[c.id] && cardShows(c)), f.sort, cardThing, types), (c) => c.id, calm);
  const mainLines = briefSort(namedOrder.filter((l) => !marks.later[lineMark(l)] && lineShows(l)), f.sort, lineThing, types);
  const laterCards = inPlace(briefSort(shown.filter((c) => marks.later[c.id] && cardShows(c)), f.sort, cardThing, types), (c) => c.id, calm);
  const laterLines = briefSort(namedOrder.filter((l) => marks.later[lineMark(l)] && lineShows(l)), f.sort, lineThing, types);
  const laterShown = laterCards.length + laterLines.length;
  const mainShown = mainCards.length + mainLines.length;
  const filtering = briefFilterOn(f);
  // A filter that leaves only what was set aside opens its fold.
  const laterIsOpen = laterOpen || (filtering && !mainShown && laterShown > 0);
  const total = decisions.filter(still).length + lines.length;
  const showing = [...mainCards, ...laterCards].filter(still).length + mainLines.length + laterLines.length;
  // Step 1.27, Nate's note on filter-hides-pick: "A filter cannot hide Start here without saying so."
  const pickHidden = filtering && current !== null && !mainCards.some((c) => c.id === current);

  // Row F11: where a person is. The ring is not on the outlined card, which already says where to start, and not on a
  // done card. A card that is gone has nothing to draw it on, so it has no ring.
  const ids = [...mainCards.map((c) => c.id), ...mainLines.map(lineMark), ...laterCards.map((c) => c.id), ...laterLines.map(lineMark), ...nothing.map((c) => c.id)];
  const hereAt = here?.at && !marks.done[here.at] ? here.at : null;
  const ringAt = hereAt !== current ? hereAt : null;
  const [inView, setInView] = useState<ReadonlySet<string>>(() => new Set());
  // On a narrow stage the strip of circles stays at the top. What sits under it is not in view.
  const [cover, setCover] = useState(0);
  // Step 2.65: with one thing at a time the card on the page changes with no change to the list, so it says which it is.
  const [oneAt, setOneAt] = useState<string | null>(null);
  const watched = `${ids.map((id) => (marks.done[id] ? `${id}+` : id)).join(" ")} ${nothingOpen} ${laterIsOpen} ${oneAt}`;
  useEffect(() => {
    const seen = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.glide ?? "";
          if (seenNow(e)) seen.add(id);
          else seen.delete(id);
        }
        setInView(new Set(seen));
      },
      { root: stageEl(), rootMargin: `-${cover}px 0px 0px 0px`, threshold: [0, 0.2, IN_VIEW, 0.6, 0.8, 1] },
    );
    for (const el of document.querySelectorAll<HTMLElement>('[data-region="stage"] [data-glide]')) io.observe(el);
    return () => io.disconnect();
  }, [watched, cover]);

  // Row F9, Nate's answer on first-motion: when a card goes first, the feed scrolls to the top and the cards glide. On Later they glide the
  // same, and the feed stays where it is. It took 180 ms, and since Dec 29 it takes what every thing that travels does. Under reduced
  // motion nothing glides, row L6.
  useLayoutEffect(() => keepSpot(calm?.spot), [calm]);
  useEffect(() => () => drop?.(), [drop]);
  const [glide] = useState(() => glider("data-glide"));
  /** Whether the press now being drawn takes the feed to its top. Null when there is none. */
  const goesUp = useRef<boolean | null>(null);
  /** The card that is being marked done or set aside. */
  const pressed = useRef<PressedAt | null>(null);
  useLayoutEffect(() => {
    if (pressed.current) keepPressed(pressed.current);
    pressed.current = null;
    const up = goesUp.current;
    if (up === null) return;
    goesUp.current = null;
    const stage = stageEl();
    if (up && stage) stage.scrollTop = 0;
    glide.to(document.body);
  }, [marks, glide]);
  const press = (did: BriefUse, what: { card: Card } | { line: Line }, change: (m: BriefMarks) => BriefMarks, top = false) => {
    glide.from(document.body);
    goesUp.current = top;
    if (did === "done" || did === "later") pressed.current = pressedAt("card" in what ? what.card.id : lineMark(what.line));
    // Step 2.13: a press that says where a card goes puts every card in its place. Done and Later only take one out.
    if (did === "first" || did === "back") drop?.();
    setMarks(change);
    use?.(did, what);
  };
  const notFirst = (m: BriefMarks, id: string) => (m.first === id ? null : m.first);
  const decided = (id: string, says: Sentence) => {
    pressed.current = pressedAt(id);
    setMarks((m) => ({ ...m, done: { ...m.done, [id]: says }, first: notFirst(m, id) }));
  };
  const stateOf = (id: string, what: { card: Card } | { line: Line }): CardState => ({
    current: id === current,
    moved,
    ringed: id === ringAt,
    done: marks.done[id],
    changed: !!marks.changed[id],
    later: !!marks.later[id],
    first: id === firstId,
    // Row F10: not on the outlined card, not on a card set aside, and never on a line, which a decision goes before.
    canFirst: "card" in what && id !== current && !marks.later[id],
    gone: gone.has(id),
    waits: id === props.waits,
    takes: can(id),
    acts: {
      first: () => press("first", what, (m) => ({ ...m, first: id }), true),
      later: () => press("later", what, (m) => ({ ...m, later: { ...m.later, [id]: true }, first: notFirst(m, id) })),
      done: () => press("done", what, (m) => ({ ...m, done: { ...m.done, [id]: MARKED_DONE }, first: notFirst(m, id) })),
      back: () => press("back", what, (m) => (m.later[id] ? { ...m, later: without(m.later, id) } : { ...m, first: notFirst(m, id) })),
      undo: () => press("undo", what, (m) => ({ ...m, done: without(m.done, id) })),
      takeBack: async () => (undo ? undo.run(id).catch((): Sentence => NOT_UNDONE) : null),
      decided: (says) => decided(id, says),
      here: () => here?.set(id),
    },
  });

  const notRead = !!feed.notRead?.length;
  const line = pending.length ? `${countWords(pending.length)} ${pending.length === 1 ? "thing needs" : "things need"} a decision.` : quietWords(nothingLeft > 0 || namedOpen > 0, notRead);
  const talkLine = namedOpen ? ` ${countWords(namedOpen)} ${namedOpen === 1 ? "line names" : "lines name"} you.` : "";
  // Step 1.54, row J5: the fold said "No things need nothing from you" once each was seen, and "Show them" for one.
  // Step 1.82: it counted only what is left, and then said "Show them" of all of them. It opens to every one, so it says each part.
  // Step 2.13: a card that stays though it is gone is still inside, so the fold counts it.
  const nothingIn = nothing.filter((c) => !marks.done[c.id]).length;
  const nothingSays = nothingWords(nothingIn, nothing.length - nothingIn);
  const rest = nothingLeft ? ` ${countWords(nothingLeft)} ${nothingLeft === 1 ? "needs" : "need"} nothing from you.` : "";

  // Step 2.65: with one thing at a time there is only one card to go to, and `here` has said which.
  const one = props.one;
  const jump = (id: string) => document.getElementById(one?.on && mainCards.some((c) => c.id === id) ? ONE_CARD : `card-${id}`)?.scrollIntoView({ block: one?.on ? "nearest" : "start" });
  const openNothing = () => {
    setNothingOpen(true);
    memory?.set("nothing", true);
    requestAnimationFrame(() => document.getElementById("wx-brief-nothing")?.scrollIntoView({ block: "start" }));
  };
  const openFiled = () => {
    setFiledOpen(true);
    memory?.set("filed", true);
    requestAnimationFrame(() => document.getElementById("wx-brief-filed")?.scrollIntoView({ block: "start" }));
  };
  const openLater = () => {
    setLaterOpen(true);
    memory?.set("later", true);
    requestAnimationFrame(() => document.getElementById("wx-brief-later")?.scrollIntoView({ block: "start" }));
  };
  const names = briefFilterNames(f, types);

  // Step 1.24, row F11: the strip shows which cards are in view, and keeps the first of them in sight as the page
  // scrolls. It moves only when the page does.
  const list = useRef<HTMLOListElement | null>(null);
  const listRef = useCallback((ol: HTMLOListElement | null) => {
    list.current = ol;
    return moreRef(ol);
  }, []);
  useEffect(() => keepInSight(list.current), [inView]);

  // Row F11: a line in the list brings its card into view and says where you are. The outlined card's line says Start
  // here, or Next, as its flag does, in plain ink: no new use of the blue, row L7. The cards in view are darker, and on
  // a phone's circles they take the ink's border. Where you are takes the focus ring's ink, row L3.
  // Step 1.24, in the phone's form: Strip shows each card by name, as a pill, and Count shows the numbered circles.
  const pills = way === "strip";
  const entry = (id: string, n: number, title: string, nothingCard = false) => {
    // Step 2.22: one that waits for a yes keeps its number, with no tick and no line through it, since nothing is done.
    const asked = id === props.waits;
    const done = Boolean(marks.done[id]) && !asked;
    const off = gone.has(id);
    // With one thing at a time, Next beside one that was just passed over reads as wrong.
    const start = id === current && (!one?.on || !oneAt || oneAt === id);
    const seen = inView.has(id);
    return (
      // Step 1.27, Nate's note on strip-pill-words: past its cap a pill's title is cut with three dots. Step 1.30, his note
      // on fixes-rows: "a pill is never wider than the strip less 32 px, so the next pill's number always shows."
      <li key={id} className={cx("@max-wide:shrink-0", pills && "@max-wide:max-w-[calc(100%-var(--wx-next-pill))]")}>
        <button
          type="button"
          onClick={() => {
            here?.set(id);
            jump(id);
          }}
          aria-current={id === hereAt ? "location" : undefined}
          aria-label={`${n}. ${title}${start ? `. ${moved ? "Next" : "Start here"}` : ""}${done ? ". Done" : asked ? ". Waits for a yes" : off ? ". Off your list" : ""}`}
          data-entry={id}
          data-start={start ? "" : undefined}
          data-in-view={seen ? "" : undefined}
          className={cx(
            "wx-btn grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-2 rounded-sm px-2 py-1 text-left text-sm hover:text-text",
            // Step 1.101: one ink for the words, and one for the border. With two on at once, the later in the built sheet won, not
            // the later here, so on a desktop no line was ever darker.
            seen ? "text-text" : "text-text-2",
            pills
              ? "@max-wide:flex @max-wide:w-auto @max-wide:max-w-full @max-wide:items-center @max-wide:rounded-full @max-wide:border @max-wide:px-3 @max-wide:py-px @max-wide:whitespace-nowrap max-desk:min-h-[var(--wx-press-area)]"
              : "@max-wide:size-6 max-desk:size-[var(--wx-press-area)] @max-wide:shrink-0 @max-wide:grid-cols-1 @max-wide:place-items-center @max-wide:rounded-full @max-wide:border @max-wide:p-0",
            seen ? "@max-wide:border-text" : start && !pills ? "@max-wide:border-accent" : "@max-wide:border-border-2",
            start && !pills && "@max-wide:bg-accent @max-wide:text-on-accent",
            id === hereAt && "wx-show-focus",
            nothingCard && "@max-wide:border-dashed",
          )}
        >
          {/* A pill leads with Start here, or Next, in ink, in the number's place. */}
          <span className={cx("font-num text-xs @max-wide:shrink-0", pills && start && "@max-wide:hidden")}>{done ? "✓" : n}</span>
          {/* Step 2.26: the line is through its words, and not through the tick beside them. Step 2.33, his pick on small-older: beside the
              cards a long title goes on for three lines. It was cut after one, and a narrow window left a word or two. */}
          <span className={cx("min-w-0 @max-wide:truncate @wide:line-clamp-3 @wide:wrap-anywhere", !pills && "@max-wide:hidden", (done || off) && "line-through")}>{title}</span>
          {start ? <span className={cx("text-xs font-label", pills ? "@max-wide:order-first @max-wide:shrink-0 @max-wide:text-text" : "@max-wide:hidden")}>{moved ? "Next" : "Start here"}</span> : null}
        </button>
      </li>
    );
  };
  // A fold's pill: it opens the fold and goes to it. Dashed, since what it opens needs nothing from you now. Later's is
  // solid: what was set aside still counts.
  const pillOf = "wx-btn @max-wide:rounded-full @max-wide:border @max-wide:border-border-2 @max-wide:px-3 @max-wide:py-px @max-wide:whitespace-nowrap max-desk:min-h-[var(--wx-press-area)]";
  const foldPill = cx(pillOf, "@max-wide:border-dashed");
  const laterAt = mainShown;
  const nothingAt = mainShown + (laterIsOpen ? laterShown : 0);

  // Row F11, Nate's answer on named-lines-here: the lines that name you take a line in the list, so the list adds up
  // to the count, row F7. Step 1.25: what was set aside takes one line, Later, and its own lines when its fold is open.
  const index = (
    <ol ref={listRef} aria-label="The Brief, in order" data-scrolls-x="" data-way={way} className="m-0 grid list-none gap-px p-0 @max-wide:flex @max-wide:items-center @max-wide:gap-2 @max-wide:overflow-x-auto @max-wide:border-b @max-wide:border-border @max-wide:bg-bg @max-wide:h-[calc(var(--wx-space-6)+var(--wx-space-2)+var(--wx-line))] @max-wide:py-1 @max-wide:[scrollbar-width:none]">
      {mainCards.map((c, i) => entry(c.id, i + 1, textOf(c.title)))}
      {mainLines.map((l, i) => entry(lineMark(l), mainCards.length + i + 1, lineTitle(l, threadName(named, l))))}
      {laterShown ? (
        <li className="mt-2 border-t border-border pt-2 @max-wide:mt-0 @max-wide:shrink-0 @max-wide:border-t-0 @max-wide:pt-0">
          <button type="button" data-fold-pill="later" onClick={openLater} className={cx(pillOf, "w-full px-2 py-1 text-left text-sm text-text-2 hover:text-text @max-wide:w-auto")}>
            Later, {whole.format(laterShown)}
          </button>
        </li>
      ) : null}
      {laterIsOpen ? laterCards.map((c, i) => entry(c.id, laterAt + i + 1, textOf(c.title))) : null}
      {laterIsOpen ? laterLines.map((l, i) => entry(lineMark(l), laterAt + laterCards.length + i + 1, lineTitle(l, threadName(named, l)))) : null}
      {filed.length ? (
        // Step 1.24: in the phone's form, the folds have pills too. The wide list keeps only Nothing to do, as before.
        <li className="hidden @max-wide:block @max-wide:shrink-0">
          <button type="button" data-fold-pill="filed" onClick={openFiled} className={cx(foldPill, "text-sm text-text-2 hover:text-text")}>
            Filed, {whole.format(filed.length)}
          </button>
        </li>
      ) : null}
      {nothing.length ? (
        <li className="mt-2 border-t border-border pt-2 @max-wide:mt-0 @max-wide:shrink-0 @max-wide:border-t-0 @max-wide:pt-0">
          <button type="button" data-fold-pill="nothing" onClick={openNothing} className={cx(foldPill, "w-full px-2 py-1 text-left text-sm text-text-2 hover:text-text @max-wide:w-auto")}>
            Nothing to do, {whole.format(nothingLeft)}
          </button>
        </li>
      ) : null}
      {nothingOpen ? nothing.map((c, i) => entry(c.id, nothingAt + i + 1, textOf(c.title), true)) : null}
    </ol>
  );

  const all = mainCards.map((c) => <Decision key={c.id} card={c} s={stateOf(c.id, { card: c })} onCall={onCall} onAsk={onAsk} onOpen={onOpen} tray={tray} pin={pin} me={me} app={app} />);
  const feedColumn = (
    <>
      {above}
      <header data-hello="" className="grid gap-1">
        <h2 className="m-0 font-display text-xl font-label">{greeting}.</h2>
        <p className="m-0 text-text-2">
          <Sentences words={`${checked ? `I checked ${checked}. ` : ""}${line}${talkLine}${rest}`} />
        </p>
      </header>
      {stale ? (
        <Notice kind="warning">
          <Sentences words={stale} />
        </Notice>
      ) : null}
      {note ? <NoteLine note={note} /> : null}
      {/* Step 1.25, row S5: the page says what a filter hides, by name, with Clear. A sort alone says All. */}
      {filtering && total ? (
        <p data-filter-shown="" className="m-0 flex flex-wrap items-baseline gap-x-2 text-sm text-text-2">
          <span>
            <b className="font-label text-text">{showing === total ? `All ${whole.format(total)}` : `Showing ${whole.format(showing)} of ${whole.format(total)}`}.</b> {names.join(". ")}.
            {pickHidden ? <span data-pick-hidden="">{` ${moved ? "Next" : "Start here"} is hidden.`}</span> : null}
          </span>
          {filter ? (
            <button type="button" data-filter-clear="" onClick={() => filter.set(noBriefFilter)} className="wx-btn text-text underline">
              Clear
            </button>
          ) : null}
        </p>
      ) : null}
      {one && !one.on && waiting.length > 1 ? (
        <p className="m-0 flex justify-end">
          <Button tone="quiet" edge="end" data-one-on="" className="py-0" onClick={() => one.set(true)}>
            One at a time
          </Button>
        </p>
      ) : null}
      {one?.on ? (
        // A filter is another round: what it hides is not passed over, and not gone.
        <OneAtATime key={JSON.stringify(f)} way={one} cards={mainCards.filter(still)} done={marks.done} waits={props.waits ?? null} start={current} here={here} me={me} app={app} onCall={onCall} onOpen={onOpen} decided={decided} shows={setOneAt}>
          {all}
        </OneAtATime>
      ) : (
        all
      )}
      {filtering && total && !showing ? (
        <p data-filter-none="" className="m-0 text-text-2">
          Nothing here matches the filter.
        </p>
      ) : null}
      {named && mainLines.length ? (
        <section aria-label="Lines that name you" data-section="named" className="grid gap-3">
          {mainLines.map((l) => (
            <NamedLine key={l.id} line={l} gone={named.gone(l)} thread={threadName(named, l)} s={stateOf(lineMark(l), { line: l })} answer={named.answer} />
          ))}
        </section>
      ) : null}
      {/* Step 1.25: Later's own fold, after the open cards and the lines, before what was filed. It starts folded. What is
          in it still says it was set aside, with Put it back, and still counts. */}
      {laterShown ? (
        <section id="wx-brief-later" aria-label="Set aside for later" data-section="later" className="scroll-mt-3 rounded-lg border border-border bg-surface px-4 py-2">
          <Fold
            keep="later"
            open={laterIsOpen}
            onOpenChange={setLaterOpen}
            label={`${countWords(laterShown)} set aside for later. ${laterShown === 1 ? "Show it" : "Show them"}`}
            openLabel={`${countWords(laterShown)} set aside for later. ${laterShown === 1 ? "Hide it" : "Hide them"}`}
          >
            <div className="grid gap-3 pt-1">
              {laterCards.map((c) => (
                <Decision key={c.id} card={c} s={stateOf(c.id, { card: c })} onCall={onCall} onAsk={onAsk} onOpen={onOpen} tray={tray} pin={pin} me={me} app={app} />
              ))}
              {named
                ? laterLines.map((l) => <NamedLine key={l.id} line={l} gone={named.gone(l)} thread={threadName(named, l)} s={stateOf(lineMark(l), { line: l })} answer={named.answer} />)
                : null}
            </div>
          </Fold>
        </section>
      ) : null}
      {filed.length ? (
        <section id="wx-brief-filed" aria-label="Filed for you" data-section="filed" className="scroll-mt-3 rounded-lg border border-border bg-surface px-4 py-2">
          <Fold keep="filed" open={filedOpen} onOpenChange={setFiledOpen} label={`${countWords(filed.length)} filed for you since yesterday. ${filed.length === 1 ? "Show it" : "Show them"}`} openLabel={`${countWords(filed.length)} filed for you since yesterday. ${filed.length === 1 ? "Hide it" : "Hide them"}`}>
            <ul className="m-0 grid list-none p-0">
              {filed.map((c) => (
                <FiledRow key={c.id} card={c} undone={isTaken(c)} asks={decisions.some((d) => d.id === c.id)} gone={gone.has(c.id)} onUndo={unfile} />
              ))}
            </ul>
          </Fold>
        </section>
      ) : null}
      {nothing.length ? (
        <section id="wx-brief-nothing" aria-label="Nothing to do" data-section="nothing" className="scroll-mt-3 rounded-lg border border-border bg-surface px-4 py-2">
          <Fold
            keep="nothing"
            open={nothingOpen}
            onOpenChange={setNothingOpen}
            label={`${nothingSays} ${nothing.length === 1 ? "Show it" : "Show them"}`}
            openLabel={`${nothingSays} ${nothing.length === 1 ? "Hide it" : "Hide them"}`}
          >
            <div className="grid gap-3 pt-1">
              {nothing.map((c) => (
                <Nothing key={c.id} card={c} ringed={c.id === ringAt} gone={gone.has(c.id)} onHere={() => here?.set(c.id)} marks={marks} setMarks={setMarks} onAsk={onAsk} onOpen={onOpen} tray={tray} pin={pin} />
              ))}
            </div>
          </Fold>
        </section>
      ) : null}
      <p data-feed-end="" className="m-0 border-t border-border pt-3 text-sm text-text-2">
        <b className="font-label text-text">
          <Sentences words={endWords(notRead)} />
        </b>{" "}
        <Sentences words={`Last checked ${lastChecked}.${laterCount ? ` ${countWords(laterCount)} set aside for later.` : ""}`} />
      </p>
    </>
  );

  return <BriefFrame feed={feedColumn} index={index} onCover={setCover} split={props.split} />;
}
