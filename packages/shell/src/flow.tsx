import { type Flow, keptStay } from "@wxbase/contracts";
import { Button, cx } from "@wxbase/ui";
import { type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode, use, useCallback, useState, useSyncExternalStore } from "react";
import { MoreOfThem, NotFurther, WaySwitch } from "./flow-bits";
import { ByStep, ByTime, sizeFor, TIME_COLUMNS } from "./flow-drawn";
import { changesSince, type Drawn, type FlowReads, goToRow, itemOf, missedSince, nextItem, rowIn, rowNamed, useDrawn, useFlowTime } from "./flow-hold";
import { FADES, NarrowFlow } from "./flow-narrow";
import { cameFrom, type FlowTimes, flowTimes, placesOf, saidAt, type Shown, standing } from "./flow-time";
import { GlanceCorner } from "./glance-corner";
import { moreRef } from "./more-right";
import { NotRead } from "./not-read";
import { usePhone } from "./phone";
import { BasicOrDetail, saidTwoWays } from "./reads";
import { PlayButton, TimeHandle, useWide } from "./time-handle";

// Steps 2.51 and 2.52, rows S14, S12, S20, A14 and L6. A Flow: work that moves through steps the app names, by step or by time, now or as it
// stood. It shows only what the app sent, and going back in time changes nothing. Nate's picks, Dec 29: "Yes, a small switch on the Flow"
// and "A handle under the drawing".

/** A step narrower than this has no room for a name, so by step it is drawn as on a phone. */
const STEP_ROOM = 120;
/** On a phone it starts right under the top row. Under a title that is drawn on the page it stays under that. */
const PHONE_EDGE = "-mx-3 -mt-3 h-[calc(100%+var(--wx-space-3)*2)] px-3 pb-3 [[data-page-title]+*>&]:mt-0 [[data-page-title]+*>&]:h-[calc(100%+var(--wx-space-3))]";
const whole = new Intl.NumberFormat("en");
export function FlowPlace(p: FlowReads) {
  const { store } = p;
  const n = useSyncExternalStore(store.watch, store.now, store.now);
  const plain = (says: ReactNode) => (
    <div data-frame-layout="flow">
      <p className="m-0 text-text-2">{says}</p>
    </div>
  );
  if (n.failed) return <div data-frame-layout="flow"><NotRead says={`${p.name} could not be read.`} again={store.retry} /></div>;
  if (!n.flow) return plain("Reading where everything stands.");
  if (!n.flow.items.length && !n.flow.more) return plain(p.empty ?? "Nothing is in this yet.");
  return <FlowHere {...p} flow={n.flow} further={n.further} />;
}

type TipAt = { says: string; left: number; top: number };
/** What an item says when it is pointed at or has focus: all of it, where it is a square or its name is cut. */
function tipOf(el: Element | null): TipAt | null {
  const item = itemOf(el);
  const says = item?.dataset["says"];
  const row = rowIn(item);
  if (!item || !says || !row || !row.contains(el)) return null;
  const cut = [...row.querySelectorAll<HTMLElement>(".truncate")].some((x) => x.scrollWidth > x.clientWidth);
  if (row.childElementCount && !cut) return null;
  const box = row.getBoundingClientRect();
  return { says, left: box.left, top: box.bottom };
}
const Tipped = ({ at }: { at: TipAt }) => (
  <div data-flow-tip="" aria-hidden="true" style={{ left: `min(${at.left}px, calc(100% - var(--wx-space-7) * 5 - var(--wx-space-3)))`, top: at.top }} className="pointer-events-none fixed z-60 mt-1 max-w-[calc(var(--wx-space-7)*5)] rounded-sm bg-text px-2 py-1 text-xs text-bg shadow-lifted wrap-anywhere">
    {at.says}
  </div>
);

const Things = (n: number, one: string, many: string) => `${whole.format(n)} ${n === 1 ? one : many}`;

/** What the line under the buttons says: when a person was last here, how it stood, or what a play left behind. */
function bandWords(f: FlowTimes, o: { shown: Shown; since: number | null; seen: number | null; byStep: boolean }): string {
  if (o.shown !== null) {
    const lost = o.byStep ? standing(f, o.shown).unknown : [];
    const first = lost[0];
    const why = first && !keptStay(first.stay) ? first.stay.notKept : "";
    const them = !first ? "" : lost.length === 1 ? ` Where ${first.item.label} was then is not known. ${why}` : ` Where ${whole.format(lost.length)} of them were then is not known.`;
    return `This is how it stood on ${saidAt(o.shown, f.now)}.${them}`;
  }
  if (o.since !== null) {
    const { since } = o;
    const moved = f.items.filter((i) => cameFrom(f, i, since, null)).length;
    return moved ? `${whole.format(moved)} moved or ${moved === 1 ? "is" : "are"} new since ${saidAt(since, f.now)}. Each says where it came from.` : `Nothing moved since ${saidAt(since, f.now)}.`;
  }
  if (o.seen === null) return f.changes.length ? `You can go back to ${saidAt(f.from, f.now)}.` : `Nothing has moved since ${saidAt(f.from, f.now)}.`;
  const last = `You were last here ${saidAt(o.seen, f.now)}.`;
  if (o.seen < f.from) return last;
  const n = changesSince(f, o.seen);
  return `${last} ${n ? `${Things(n, "change", "changes")} since.` : "Nothing has changed since."}`;
}

type Box = { wide: number; tall: number; em: number };
const boxOf = (el: HTMLElement): Box => ({ wide: el.clientWidth, tall: el.clientHeight, em: Number.parseFloat(getComputedStyle(el).fontSize) || 14 });

function FlowHere({ flow, further, ...p }: FlowReads & { flow: Flow; further: Drawn["further"] }) {
  const f = flowTimes(flow);
  const phone = usePhone();
  const [wide, measured] = useWide();
  const atEdge = use(GlanceCorner) !== null || phone;
  const t = useFlowTime(f, p);
  const d = { ...p, flow, further, f, t };
  // A phone, and a stage too narrow for a name in each step, get the narrow drawing. Until the stage is measured the wide one stands here with
  // nothing drawn in it, so both are measured at once and the first drawing takes one pass less.
  const narrow = phone || (wide > 0 && wide / f.steps.length < STEP_ROOM);
  return (
    // What is measured is as wide in both drawings. The narrow one goes to the stage's edges, and measured there it was 32 wider, so on some
    // widths each drawing asked for the other, for ever.
    <div ref={measured} className="h-full min-h-0">
      {narrow ? (
        // The stage of a Flow does not scroll. Where Flashback makes it taller than a phone on its side, this does. What moved goes to the top of
        // the list as time goes back, and the browser scrolled to keep the old first one still. That took the arrows from under the thumb.
        <div ref={moreRef} data-flow-frame="" className={cx("min-h-0", atEdge ? cx(FADES, "overflow-x-hidden overflow-y-auto [overflow-anchor:none]", phone ? PHONE_EDGE : "-m-4 h-[calc(100%+var(--wx-space-4)*2)] px-4 pb-4") : "h-full")}>
          <NarrowFlow {...d} wide={wide} />
        </div>
      ) : (
        <WideFlow {...d} />
      )}
    </div>
  );
}

function WideFlow({ flow, f, further, t, seen, onOpen, way, onWay, name }: Drawn) {
  const { shown, go, playing, plays, stop, hand } = t;
  const since = t.since ?? null;
  const [wideStep, setWideStep] = useState<string | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  /** It is about the time it was said at, so a step in time takes it away. */
  const [tip, setTip] = useState<{ at: TipAt; shown: Shown } | null>(null);
  const tell = (at: TipAt | null) => setTip(at && { at, shown });

  const now = shown === null;
  const stood = standing(f, shown);
  const d = { f, standing: stood, shown, since, name, onOpen };
  // By step, one change back or on moves one thing among many, and nothing would say which. So what came to its place at the time shown says so.
  const steps = since === null && shown !== null && shown > f.from ? { ...d, since: shown - 1 } : d;

  const measured = useCallback(
    (el: HTMLDivElement | null) => {
      hand.into(el);
      if (!el) return undefined;
      setBox(boxOf(el));
      const o = new ResizeObserver(() => setBox(boxOf(el)));
      o.observe(el);
      return () => o.disconnect();
    },
    [hand],
  );
  useDrawn(hand, `${way} ${placesOf(stood)} ${box?.wide} ${box?.tall} ${wideStep}`);

  const keys = (e: KeyboardEvent) => {
    const from = itemOf(e.target as Element);
    const box = hand.el();
    if (!from || !box || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const to = nextItem(box, from, e.key);
    if (to === null) return;
    e.preventDefault();
    goToRow(rowIn(to));
  };
  const focused = (e: FocusEvent) => {
    hand.hold(e);
    tell(e.target.matches(":focus-visible") ? tipOf(e.target) : null);
  };
  const pointed = (e: PointerEvent) => (e.pointerType === "touch" ? undefined : tell(tipOf(e.target as Element)));
  const nextNeeding = () => {
    const all = stood.needing.flatMap((i) => rowNamed(hand.el(), i.item.id) ?? []);
    goToRow(all[(all.findIndex((x) => x.contains(document.activeElement)) + 1) % all.length]);
  };

  const missed = missedSince(f, seen);
  const says = bandWords(f, { shown, since, seen, byStep: way === "step" });
  const twoWays = flow.items.some((i) => saidTwoWays(i.line, i.detail));
  return (
    <div data-frame-layout="flow" data-flow={now ? "now" : "past"} data-playing={playing ? "" : undefined} className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-3">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <WaySwitch way={way} onWay={onWay} />
          {missed !== null ? <PlayButton data-flow-play="missed" says={further === "reading" ? "Reading further back" : "Play what I missed"} playing={playing && plays === "missed"} disabled={further === "reading" || (playing && plays !== "missed")} onPlay={() => t.playMissed(missed)} onStop={stop} /> : null}
          {f.changes.length ? <PlayButton data-flow-play="all" says="Play from the start" playing={playing && plays === "all"} disabled={playing && plays !== "all"} onPlay={t.playAll} onStop={stop} /> : null}
          <span className="ml-auto flex flex-wrap items-center gap-2">
            {/* In the past it keeps its room, so nothing under it moves. */}
            {stood.needing.length ? <Button tone="quiet" data-flow-needs="" className={cx(!now && "invisible")} onClick={nextNeeding}>{Things(stood.needing.length, "needs a person", "need a person")}</Button> : null}
            {twoWays ? <BasicOrDetail of="the items" /> : null}
          </span>
        </div>
        {/* It is as tall at now as in the past, so the drawing stays where it is under a hand on the handle. */}
        <div data-flow-band="" className={cx("flex items-center gap-3 rounded-sm py-1 text-sm", now ? "border-y border-transparent text-text-2" : "border border-border-2 bg-bg-2 px-3")}>
          <span role="status" aria-live={playing ? "off" : "polite"} className="min-w-0 wrap-anywhere">{says}</span>
          {now && since !== null && !playing ? (
            <Button onClick={t.done}>Done</Button>
          ) : (
            <Button className={cx("ml-auto shrink-0", now && "invisible")} onClick={() => go(null)}>Back to now</Button>
          )}
        </div>
        <NotFurther further={further} f={f} />
        <MoreOfThem flow={flow} onOpen={onOpen} />
      </div>
      <div
        ref={measured}
        onKeyDown={keys}
        onFocus={focused}
        onBlur={() => {
          hand.letGo();
          tell(null);
        }}
        onPointerOver={pointed}
        onPointerLeave={() => tell(null)}
        className="min-h-0 min-w-0"
      >
        {box === null ? null : way === "step" ? <ByStep {...steps} size={sizeFor(steps, box.tall - 2.4 * box.em, box.em)} wide={wideStep} onWide={setWideStep} /> : <ByTime {...d} />}
      </div>
      {f.changes.length ? <TimeHandle at={f} shown={shown} go={go} marks={way === "step"} wide={box !== null && box.wide >= STEP_ROOM * 4} columns={way === "time" ? cx("pr-5", TIME_COLUMNS) : undefined} /> : null}
      {tip && tip.shown === shown ? <Tipped at={tip.at} /> : null}
    </div>
  );
}
