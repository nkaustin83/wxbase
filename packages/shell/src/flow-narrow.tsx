import { Button, cx, Fold, FoldKeep } from "@wxbase/ui";
import { type KeyboardEvent, type RefObject, use, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreOfThem, NotFurther, WaySwitch } from "./flow-bits";
import { ByTime } from "./flow-drawn";
import { type Drawn, goToRow, itemOf, missedSince, nextItem, rowIn, rowNamed, useDrawn, type useFlowTime } from "./flow-hold";
import { Mark, type NarrowStood, StepList, StepMap } from "./flow-map";
import { cameFrom, type FlowTimes, needsPerson, placesOf, saidAt, type Shown, standing, type Stood } from "./flow-time";
import { GlanceCorner } from "./glance-corner";
import { moreRef } from "./more-right";
import { usePhone } from "./phone";
import { saidTwoWays } from "./reads";
import { TimeMarks, TimeStep, TimeTrack } from "./time-handle";

// Steps 2.56 and 2.60, rows S14, S12, S20, S4 and S5: a Flow on a phone, and on a stage too narrow for a name in each step, in the order of rows
// Nate gave on Dec 30. One line named Steps, folded: what needs a person and what moved, in words. Open, it has the two buttons, every step,
// and a switch named Flashback: "it opens under the list with a "Flashback" toggle when the index is open for the back in time to show under
// the list. It persists if index is collapsed." Then the list, and nothing else. By step or by time is picked at the right end of the glance
// strip, and on a phone, where a Flow has no glance, at the right end of the line named Steps.

const day = new Intl.DateTimeFormat("en", { weekday: "long" });
const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
/** When a person was last here, short enough for a button: earlier today, yesterday, a day of this week, or a date. */
export function shortDay(t: number, now: number): string {
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? "earlier today" : days === 1 ? "yesterday" : days < 7 ? day.format(t) : date.format(t);
}

/** On a small phone the day and the time take a line each, and neither is cut in two. */
const dayThenTime = (said: string) => said.replace(/ /g, "\u00a0").replace(/\u00a0(?=\d+:)/, " ");

/** The names the two are kept under, so a place comes back with them as they were left. Row S20. */
const STEPS = "flow-steps";
const FLASHBACK = "flow-flashback";
/** What has more below fades at its end, so it does not look as if it ended there. The shell does so with a record. */
export const FADES = "data-more-below:[mask-image:linear-gradient(to_top,transparent,var(--wx-fade-ink)_var(--wx-space-4))]";
/** Under this the two buttons have no room side by side, so the second says less. */
const ONE_LINE = 316;

/** In a step: what needs a person, then what moved, the newest first, and then the rest. */
function ranked(f: FlowTimes, shown: Shown, moved: (i: Stood) => string | null): NarrowStood {
  const bare = standing(f, shown);
  const rank = (i: Stood) => (needsPerson(i.stay) ? 0 : moved(i) ? 1 : 2);
  return { ...bare, steps: bare.steps.map((s) => ({ ...s, items: s.items.map((i) => ({ i, r: rank(i) })).sort((x, y) => x.r - y.r || (x.r === 1 ? y.i.since - x.i.since : 0)).map((x) => x.i) })) };
}
const needWords = (n: number) => (n ? `${n} ${n === 1 ? "needs" : "need"} a person` : "Nothing needs a person");

export function NarrowFlow({ flow, f, further, t, time, seen, onOpen, way, onWay, name, wide }: Drawn & { wide: number }) {
  const { shown, playing, hand } = t;
  const { into } = hand;
  const corner = use(GlanceCorner);
  const phone = usePhone();
  const memory = use(FoldKeep);
  const [open, setOpen] = useState(() => memory?.isOpen(STEPS) ?? false);
  const fold = (next: boolean) => {
    setOpen(next);
    setLeft(false);
    memory?.set(STEPS, next);
  };
  // A page opened at a time that is past has it on, since a switch never hides what the page is showing.
  const [flash, setFlash] = useState(() => (memory?.isOpen(FLASHBACK) ?? false) || time !== null);
  /** It was switched off while the page showed the past, so the page went to now and says so. */
  const [left, setLeft] = useState(false);
  /** What is under the list and is to be in sight, and have the focus when it is named. On a phone on its side it is under the fold of the page. */
  const [goal, setGoal] = useState<{ focus?: string } | null>(null);
  useEffect(() => {
    const el = goal ? bar.current : null;
    if (!el) return;
    el.scrollIntoView({ block: "nearest" });
    if (goal?.focus) el.querySelector<HTMLElement>(goal.focus)?.focus({ preventScroll: true });
  }, [goal]);
  const flashback = (next: boolean) => {
    setFlash(next);
    memory?.set(FLASHBACK, next);
    setLeft(!next && !(now && !playing));
    if (next) setGoal({});
    else t.go(null);
  };
  /** The step that is open in the list. Null: what needs a person and what moved, from every step. */
  const [on, setOn] = useState<string | null>(null);
  const [target, setTarget] = useState<{ id: string; n: number } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const steps = useRef<HTMLDivElement>(null);
  // It grows inside the page's box as it opens, and the box itself does not. So whether it has more below is looked at again then.
  useEffect(() => {
    const box = steps.current?.closest("[data-flow-frame]");
    if (!box || !steps.current) return;
    const grown = new ResizeObserver(() => box.dispatchEvent(new Event("scroll")));
    grown.observe(steps.current);
    return () => grown.disconnect();
  }, []);
  const now = shown === null;
  const byStep = way === "step";
  const missed = missedSince(f, seen);

  const marked = now && !playing ? (missed !== null && missed >= f.from ? missed : null) : (t.since ?? null);
  const from = marked ?? (shown !== null && shown > f.from ? shown - 1 : null);
  const moved = (i: Stood) => (from === null ? null : cameFrom(f, i, from, shown));
  const stood = ranked(f, shown, moved);
  useDrawn(hand, `${way} ${on} ${placesOf(stood)}`);

  const page = on === null ? 0 : stood.steps.findIndex((s) => s.step.id === on) + 1;
  const turnTo = (n: number) => setOn(stood.steps[n - 1]?.step.id ?? null);
  const keys = (e: KeyboardEvent) => {
    const at = itemOf(e.target as Element);
    const box = hand.el();
    if (!at || !box || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!byStep || !by) {
      const to = nextItem(box, at, e.key);
      if (to === null) return;
      e.preventDefault();
      return goToRow(rowIn(to));
    }
    e.preventDefault();
    let n = page + by;
    while (n > 0 && n <= stood.steps.length && !stood.steps[n - 1]?.items.length) n += by;
    if (n < 0 || n > stood.steps.length) return;
    hand.toFirst();
    turnTo(n);
  };

  const nextNeeding = () => {
    const n = (target?.n ?? -1) + 1;
    const item = stood.needing[n % stood.needing.length];
    if (!item) return;
    setOn(null);
    setTarget({ id: item.item.id, n });
  };
  const taken = useCallback((row: HTMLElement | null) => {
    goToRow(row);
    row?.setAttribute("data-taken", "");
  }, []);
  useEffect(() => {
    if (target) taken(rowNamed(hand.el(), target.id));
  }, [target, hand, taken]);
  // By time the map is the same, and a step in it goes to that step's items, as the Brief's index goes to a card.
  const goes = (step: string) => {
    const group = hand.el()?.querySelector(`[data-flow-drawn="time"] [data-flow-step="${CSS.escape(step)}"]`);
    group?.scrollIntoView({ block: "start" });
    taken(rowIn(group?.querySelector("[data-flow-item]")));
  };

  // On a phone the switch is at the end of this line, so open, Flashback has a line of its own under it. With nothing to go back to there is neither.
  const small = wide > 0 && wide < ONE_LINE;
  const twoLines = phone && open && f.changes.length > 0;
  const count = marked === null ? 0 : stood.steps.flatMap((s) => s.items).filter((i) => moved(i)).length;
  const stoodSays = `As it stood, ${saidAt(shown ?? f.now, f.now)}`;
  // Folded, the line says what the two buttons say. In the past it says the time instead, since a fold never hides what the page is showing.
  const folded = now ? `${needWords(stood.needing.length)}${marked !== null && marked === missed ? `, ${count} moved` : ""}` : dayThenTime(saidAt(shown, f.now));
  const toNow = () => {
    setGoal({ focus: "[role=slider]" });
    t.go(null);
  };

  const underList = flash && f.changes.length > 0;
  // What the list lacks is said with the steps folded too.
  const lacks =
    further === "failed" || flow.more ? (
      <div className="grid gap-1 pb-1">
        <NotFurther further={further} f={f} />
        <MoreOfThem flow={flow} onOpen={onOpen} />
      </div>
    ) : null;
  const draws = { f, stood, shown, moved, page, onPage: turnTo, name, onOpen, wide, plays: flash, twoWays: flow.items.some((i) => saidTwoWays(i.line, i.detail)) };
  const every = () => {
    hand.toFirst();
    setOn(null);
  };
  const toSteps = () => {
    fold(true);
    steps.current?.querySelector<HTMLElement>("[data-wx-fold] > button")?.focus();
  };
  return (
    <div ref={into} data-frame-layout="flow" data-flow={now ? "now" : "past"} data-narrow="" data-playing={playing ? "" : undefined} className={cx("grid h-full min-h-0 grid-cols-[minmax(0,1fr)] gap-2", underList ? cx(open ? "min-h-[calc(var(--wx-space-7)*6)]" : "min-h-[calc(var(--wx-space-7)*4.5)]", "grid-rows-[minmax(0,auto)_minmax(min(var(--wx-space-7)*2.5,40%),1fr)_auto] [@media(orientation:landscape)_and_(pointer:coarse)]:grid-rows-[max-content_minmax(min(var(--wx-space-7)*2.5,40%),1fr)_auto]") : "grid-rows-[minmax(0,auto)_minmax(min(var(--wx-space-7)*2.5,50%),1fr)] [@media(orientation:landscape)_and_(pointer:coarse)]:grid-rows-[max-content_minmax(min(var(--wx-space-7)*2.5,50%),1fr)]")}>
      {corner ? createPortal(<WaySwitch way={way} onWay={onWay} />, corner) : null}
      {/* The list keeps room for two items on a short phone, and the open steps then scroll by themselves. A phone on its side has no room for
          that, a step is taller than what is left, so there they are whole and the page scrolls. */}
      <div className={cx("grid min-h-0 border-b border-border max-desk:-mx-3 desk:-mx-4", !now && "border-border-2")}>
      <div ref={moreRef} data-steps-box="" className={cx("grid min-h-0 content-start gap-2 overflow-x-hidden overflow-y-auto max-desk:px-3 desk:px-4", FADES, corner || phone ? null : "pt-1")}>
        {/* Where the glance strip is not over the Flow, the switch stays with it. */}
        {corner || phone ? null : <WaySwitch way={way} onWay={onWay} />}
      <div ref={steps} data-flow-steps={open ? "open" : "folded"} className={cx("-mx-3 grid gap-1 border-t border-border px-3 desk:-mx-4 desk:px-4", corner && "desk:border-t-0", phone && "border-t-0", !now && "border-border-2 bg-bg-2")}>
        <span role="status" aria-live={playing ? "off" : "polite"} className="sr-only">
          {now ? "Now." : `${stoodSays}.`}
        </span>
        <div className={cx("relative [&_[data-wx-fold]>button]:min-h-[calc(var(--wx-press-area)+var(--wx-space-2))]", twoLines && "[&_[data-wx-fold]>button]:mb-[calc(var(--wx-press-area)+var(--wx-space-2))]")}>
          <Fold label="Steps" openLabel="Steps" open={open} onOpenChange={fold}>
            <div className="grid gap-2 pb-2">
              {lacks}
              {/* It is as tall at now as in the past, so what is under it stays where it is under the thumb. */}
              <div data-flow-band="" className="flex min-h-[calc(var(--wx-press-area)+var(--wx-space-1))] flex-wrap items-center gap-2 text-sm">
                {now ? (
                  <>
                    {stood.needing.length ? (
                      <Button data-flow-needs="" onClick={nextNeeding}>
                        <Mark kind="needs" />
                        {needWords(stood.needing.length)}
                      </Button>
                    ) : (
                      <span className="text-text-2">Nothing needs a person.</span>
                    )}
                    {missed !== null ? (
                      <Button
                        data-flow-play="missed"
                        disabled={further === "reading"}
                        aria-label={small && further !== "reading" ? `${count} moved since ${shortDay(missed, f.now)}` : undefined}
                        onClick={() => {
                          // Stop and the handle are under the list, so they come with the play.
                          setGoal({ focus: "[data-flow-play]" });
                          setFlash(true);
                          setLeft(false);
                          memory?.set(FLASHBACK, true);
                          t.playMissed(missed);
                        }}
                      >
                        <Mark kind="moved" />
                        {further === "reading" ? "Reading further back" : marked === missed ? small ? `${count} moved` : `${count} moved since ${shortDay(missed, f.now)}` : `Play since ${shortDay(missed, f.now)}`} <Sign d="M4 2.5v11l9-5.5z" />
                      </Button>
                    ) : !f.changes.length ? (
                      <span className="text-text-2">Nothing has moved since {saidAt(f.from, f.now)}.</span>
                    ) : null}
                  </>
                ) : (
                  <>
                    <span aria-hidden="true" className="min-w-0">{playing ? "Playing" : phone ? "As it stood then" : stoodSays}</span>
                    <Button className="my-px ml-auto shrink-0" onClick={toNow}>
                      Back to now
                    </Button>
                  </>
                )}
              </div>
              <StepMap {...draws} onEvery={every} toSteps={toSteps} goes={byStep ? undefined : goes} />
            </div>
          </Fold>
          {/* Beside the fold. Folded, what the two buttons say. Open, Flashback, so it takes no room of its own. */}
          <div className={cx("absolute flex items-center gap-2 text-right text-sm text-balance", twoLines ? "top-[calc(var(--wx-press-area)+var(--wx-space-2)+var(--wx-line)*3)] right-0 left-0 h-[var(--wx-press-area)] justify-end" : cx("top-0 h-[calc(var(--wx-press-area)+var(--wx-space-2))]", phone ? "right-[calc(var(--wx-space-7)*2.9)] max-w-[calc(100%-var(--wx-space-7)*4.2)] text-xs" : "right-0 max-w-[calc(100%-var(--wx-space-7)*2.5)]"))}>
            {open ? (
              f.changes.length ? (
                <>
                  <span data-flash-left="" aria-hidden="true" className="text-xs whitespace-nowrap text-text desk:mr-2">
                    {left ? "Back at now." : null}
                  </span>
                  <Flashback on={flash} onChange={flashback} />
                </>
              ) : null
            ) : (
              <>
                {/* In the past a phone says the time in the row under the list, and not here too. A wide screen turned on its side may not show that row. */}
                {phone && !now ? null : <span data-steps-say="">{folded}</span>}
                {now ? null : (
                  <Button data-steps-now="" className="shrink-0" onClick={playing ? t.stop : toNow}>
                    {playing ? "Stop" : "Back to now"}
                  </Button>
                )}
              </>
            )}
          </div>
          {phone ? (
            <div className="absolute top-0 right-0 flex h-[calc(var(--wx-press-area)+var(--wx-space-2))] items-center">
              <WaySwitch way={way} onWay={onWay} />
            </div>
          ) : null}
        </div>
        {open ? null : lacks}
      </div>
      </div>
      </div>
      <div
        data-flow-list=""
        onKeyDown={keys}
        onFocus={hand.hold}
        onBlur={(e) => {
          hand.letGo();
          e.target.removeAttribute("data-taken");
        }}
        className={cx("min-h-0 min-w-0 [&_[data-flow-step]]:scroll-mt-6", underList ? "[&_[data-scroll-region]]:pb-2" : "-mb-3 desk:-mb-4 [&_[data-scroll-region]]:pb-3")}
      >
        {byStep ? <StepList {...draws} onEvery={every} toSteps={toSteps} /> : <ByTime f={f} standing={stood} shown={shown} since={from} name={name} onOpen={onOpen} />}
      </div>
      {underList ? <TimeRow bar={bar} f={f} t={t} /> : null}
    </div>
  );
}

/** Flashback, Nate's word: whether going back in time is on the page, under the list. The same switch as in Settings, with its name on it. */
function Flashback({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} data-flashback="" onClick={() => onChange(!on)} className="wx-btn flex shrink-0 items-center gap-2 text-sm text-text-2 hover:text-text max-desk:min-h-[var(--wx-press-area)]">
      Flashback
      <span aria-hidden="true" className={cx("relative h-4 w-6 rounded-full border", on ? "border-text bg-text" : "border-border-2 bg-bg-2")}>
        <span className={cx("absolute top-px size-3 rounded-full", on ? "right-px bg-bg" : "left-px bg-text-2")} />
      </span>
    </button>
  );
}

/** Going back in time, under the list. It is as tall by step as by time, and its line ends where the lengths by time end, so nothing under the thumb moves as the switch is pressed. */
function TimeRow({ bar, f, t }: { bar: RefObject<HTMLDivElement | null>; f: FlowTimes; t: ReturnType<typeof useFlowTime> }) {
  const { shown, playing } = t;
  const says = shown === null ? "Now" : saidAt(shown, f.now);
  return (
    <div ref={bar} data-time-handle="" className="-mx-3 -mt-2 grid gap-1 border-t border-border px-3 pt-2 desk:-mx-4 desk:px-4">
      <div className="flex items-center gap-2">
        <TimeStep to="before" at={f} shown={shown} go={t.go} className="px-3" />
        <TimeStep to="after" at={f} shown={shown} go={t.go} className="px-3" />
        <span aria-hidden="true" className="-my-1 min-w-0 text-sm text-balance">{dayThenTime(says)}</span>
        <Button data-flow-play="all" className="ml-auto shrink-0" onClick={playing ? t.stop : t.playAll}>
          {playing ? <Sign d="M3 3h10v10H3z" /> : <Sign d="M4 2.5v11l9-5.5z" />} {playing ? "Stop" : "Play all"}
        </Button>
      </div>
      <div className="pr-5">
        <TimeTrack at={f} shown={shown} says={says} go={t.go} big />
        <TimeMarks at={f} />
      </div>
    </div>
  );
}

const Sign = ({ d }: { d: string }) => (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3 shrink-0">
    <path d={d} fill="currentColor" />
  </svg>
);
