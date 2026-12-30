import { Button, cx } from "@wxbase/ui";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { MoreOfThem, NotFurther, WaySwitch } from "./flow-bits";
import { ByTime } from "./flow-drawn";
import { type Drawn, goToRow, itemOf, missedSince, nextItem, rowIn, rowNamed, useDrawn } from "./flow-hold";
import { FlowMap, Mark, type NarrowStood } from "./flow-map";
import { cameFrom, type FlowTimes, needsPerson, placesOf, saidAt, type Shown, standing, type Stood } from "./flow-time";
import { BasicOrDetail, saidTwoWays } from "./reads";
import { TimeMarks, TimeStep, TimeTrack } from "./time-handle";

// Step 2.56, rows S14, S12 and S20: a Flow on a phone, and on a stage too narrow for a name in each step. By Nate's pick on phone-flow, Dec
// 29: "A map, and what needs you". A person holding a phone wants what needs them, where each thing is, and what moved since they last
// looked. So the first and the last are said over the drawing, what moved is marked as it opens, and going back in time is under the thumb.

const day = new Intl.DateTimeFormat("en", { weekday: "long" });
const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
/** When a person was last here, short enough for a button: earlier today, yesterday, a day of this week, or a date. */
export function shortDay(t: number, now: number): string {
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? "earlier today" : days === 1 ? "yesterday" : days < 7 ? day.format(t) : date.format(t);
}

/** In a step: what needs a person, then what moved, the newest first, and then the rest. */
function ranked(f: FlowTimes, shown: Shown, moved: (i: Stood) => string | null): NarrowStood {
  const bare = standing(f, shown);
  const rank = (i: Stood) => (needsPerson(i.stay) ? 0 : moved(i) ? 1 : 2);
  return { ...bare, steps: bare.steps.map((s) => ({ ...s, items: s.items.map((i) => ({ i, r: rank(i) })).sort((x, y) => x.r - y.r || (x.r === 1 ? y.i.since - x.i.since : 0)).map((x) => x.i) })) };
}

export function NarrowFlow({ flow, f, further, t, seen, onOpen, way, onWay, name }: Drawn) {
  const { shown, playing, hand } = t;
  const { into } = hand;
  /** The step that is open under the map. Null: what needs a person and what moved, from every step. */
  const [on, setOn] = useState<string | null>(null);
  const [target, setTarget] = useState<{ id: string; n: number } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const now = shown === null;
  const byStep = way === "step";
  const missed = missedSince(f, seen);

  // At now, what moved since this person was last here always says so, also after they went back and came to now again. In a play it is what
  // moved since the play began.
  const marked = now && !playing ? (missed !== null && missed >= f.from ? missed : null) : (t.since ?? null);
  // One change back or on moves one thing among many. What came to its place then says so.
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
    // To the next page that holds something, and its first item gets the focus.
    e.preventDefault();
    let n = page + by;
    while (n > 0 && n <= stood.steps.length && !stood.steps[n - 1]?.items.length) n += by;
    if (n < 0 || n > stood.steps.length) return;
    hand.toFirst();
    turnTo(n);
  };

  // A press on what needs a person goes to the next one, and says which it is: on a phone nobody sees a ring that only a keyboard shows.
  const nextNeeding = () => {
    const n = (target?.n ?? -1) + 1;
    const item = stood.needing[n % stood.needing.length];
    if (!item) return;
    setOn(null);
    setTarget({ id: item.item.id, n });
  };
  useEffect(() => {
    if (!target) return;
    const row = rowNamed(hand.el(), target.id);
    goToRow(row);
    row?.setAttribute("data-taken", "");
  }, [target, hand]);

  // The buttons over the drawing go while the past is shown, so what was pressed hands its focus on to what stands under the thumb.
  const under = (what: string) => bar.current?.querySelector<HTMLElement>(what)?.focus({ preventScroll: true });
  const play = (go: () => void) => {
    go();
    under("[data-flow-play]");
  };
  const count = marked === null ? 0 : stood.steps.flatMap((s) => s.items).filter((i) => moved(i)).length;
  const stoodSays = `As it stood, ${saidAt(shown ?? f.now, f.now)}`;
  return (
    <div data-frame-layout="flow" data-flow={now ? "now" : "past"} data-narrow="" data-playing={playing ? "" : undefined} className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-2">
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <WaySwitch way={way} onWay={onWay} />
          {flow.items.some((i) => saidTwoWays(i.line, i.detail)) ? <BasicOrDetail of="the items" /> : null}
        </div>
        {/* It is as tall at now as in the past, so the drawing stays where it is under the thumb. */}
        <div data-flow-band="" className={cx("flex min-h-[calc(var(--wx-press-area)+var(--wx-space-1))] flex-wrap items-center gap-2 text-sm", !now && "rounded-sm border border-border-2 bg-bg-2 px-3")}>
          <span role="status" aria-live={playing ? "off" : "polite"} className="sr-only">
            {now ? "Now." : `${stoodSays}.`}
          </span>
          {now ? (
            <>
              {stood.needing.length ? (
                <Button data-flow-needs="" onClick={nextNeeding}>
                  <Mark kind="needs" />
                  {stood.needing.length} {stood.needing.length === 1 ? "needs" : "need"} a person
                </Button>
              ) : (
                <span className="text-text-2">Nothing needs a person.</span>
              )}
              {missed !== null ? (
                <Button data-flow-play="missed" disabled={further === "reading"} onClick={() => play(() => t.playMissed(missed))}>
                  <Mark kind="moved" />
                  {further === "reading" ? "Reading further back" : marked === missed ? `${count} moved since ${shortDay(missed, f.now)}` : `Play since ${shortDay(missed, f.now)}`} <Sign d="M4 2.5v11l9-5.5z" />
                </Button>
              ) : !f.changes.length ? (
                <span className="text-text-2">Nothing has moved since {saidAt(f.from, f.now)}.</span>
              ) : null}
            </>
          ) : (
            <>
              <span aria-hidden="true" className="min-w-0">{playing ? "Playing" : stoodSays}</span>
              <Button
                className="my-px ml-auto shrink-0"
                onClick={() => {
                  t.go(null);
                  under("[role=slider]");
                }}
              >
                Back to now
              </Button>
            </>
          )}
        </div>
        <NotFurther further={further} f={f} />
        <MoreOfThem flow={flow} onOpen={onOpen} />
      </div>
      <div
        ref={into}
        onKeyDown={keys}
        onFocus={hand.hold}
        onBlur={(e) => {
          hand.letGo();
          e.target.removeAttribute("data-taken");
        }}
        className="min-h-0 min-w-0"
      >
        {byStep ? (
          <FlowMap
            f={f}
            stood={stood}
            shown={shown}
            moved={moved}
            page={page}
            onPage={turnTo}
            onEvery={() => {
              hand.toFirst();
              setOn(null);
            }}
            name={name}
            onOpen={onOpen}
          />
        ) : (
          <ByTime f={f} standing={stood} shown={shown} since={from} name={name} onOpen={onOpen} />
        )}
      </div>
      {f.changes.length ? (
        <div ref={bar} data-time-handle="" className={cx("grid gap-1 border-t border-border pt-2", !byStep && "pr-5")}>
          <div className="flex items-center gap-2">
            <TimeStep to="before" at={f} shown={shown} go={t.go} className="px-3" />
            <TimeStep to="after" at={f} shown={shown} go={t.go} className="px-3" />
            <span aria-hidden="true" className="min-w-0 truncate text-sm">{now ? "Now" : saidAt(shown, f.now)}</span>
            <Button data-flow-play="all" className="ml-auto shrink-0" onClick={playing ? t.stop : t.playAll}>
              {playing ? <Sign d="M3 3h10v10H3z" /> : <Sign d="M4 2.5v11l9-5.5z" />} {playing ? "Stop" : "Play all"}
            </Button>
          </div>
          <div className={byStep ? "px-2" : undefined}>
            <TimeTrack at={f} shown={shown} says={now ? "Now" : saidAt(shown, f.now)} go={t.go} big />
            {byStep ? <TimeMarks at={f} /> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

const Sign = ({ d }: { d: string }) => (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3 shrink-0">
    <path d={d} fill="currentColor" />
  </svg>
);
