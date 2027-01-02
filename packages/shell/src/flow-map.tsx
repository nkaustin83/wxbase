import { type FlowStep, keptStay } from "@wxbase/contracts";
import { Button, cx } from "@wxbase/ui";
import { memo, type PointerEvent, type ReactNode, useLayoutEffect, useRef } from "react";
import type { FlowOpens } from "./flow-drawn";
import { type FlowTimes, needsPerson, type Shown, type Standing, type Stood } from "./flow-time";
import { travels } from "./glide";
import { RowOpens } from "./outside";
import { BasicOrDetail, readAs, useReads } from "./reads";
import { StageTag } from "./work";

// Step 2.60, rows S14 and S12: a Flow too narrow for its steps side by side, in two parts. The map has every step with a mark for each item, and
// stands in the fold named Steps. The list has the rest of the stage. It opens on what needs a person and what moved, by name, and a press on a
// step, or a swipe, makes it that step. Nate's picks on phone-flow, Dec 29, and on rows-built, Dec 30.

export type NarrowStood = Standing;
export type Draws = {
  f: FlowTimes;
  stood: NarrowStood;
  shown: Shown;
  /** Where an item came from, when it moved in the time that is marked. */
  moved: (i: Stood) => string | null;
  /** 0 is what needs a person and what moved, and then a page for each step. */
  page: number;
  onPage: (page: number) => void;
  onEvery: () => void;
  name: string;
  onOpen: FlowOpens;
  /** How wide the map is. It is measured where it always stands, so the fold opens at its right height at once. */
  wide: number;
  /** By time, a press on a step goes to its orders in the list, and no step is the one that is open. */
  goes?: ((step: string) => void) | undefined;
  /** Some item says itself two ways, so a step's list has the switch for it. */
  twoWays: boolean;
  /** Opens the fold with the steps in it, from a line in the list that speaks of them. */
  toSteps: () => void;
  /** Going back in time is on the page. A step then keeps room for a second line of marks, so the list does not move as time does. */
  plays: boolean;
};

const HOUR = 3_600_000;
const span = (n: number, of: string) => `${n} ${of}${n === 1 ? "" : "s"}`;
/** How long it has stood where it is, in a few letters. */
export function stands(since: number, t: number): string {
  const h = Math.floor(Math.max(0, t - since) / HOUR);
  return h < 1 ? "just now" : h < 24 ? span(h, "hour") : span(Math.floor(h / 24), "day");
}

/** One item, tall enough for a finger: its name and what it needs, then what it says, or where it came from. A long name takes a second line. */
function Item({ i, d, children }: { i: Stood; d: Draws; children?: ReactNode }) {
  const { item, stay } = i;
  const line = readAs(useReads(), item.line, item.detail);
  const moved = d.moved(i);
  const needs = needsPerson(stay);
  const age = stands(i.since, d.shown ?? d.f.now);
  const says = [item.label, line, moved, `here ${age}`].filter(Boolean).join(", ");
  const look = cx("wx-ring-in grid w-full min-w-0 gap-px rounded-sm border bg-surface px-3 py-2 text-left text-sm hover:border-text", needs ? "border-attn" : "border-border-2");
  const inside = (
    <>
      <span className="flex min-w-0 items-center justify-between gap-2">
        <span className="line-clamp-2 min-w-0 wrap-anywhere">{item.label}</span>
        {needs && keptStay(stay) && stay.stage ? <span className="shrink-0"><StageTag stage={stay.stage} /></span> : null}
      </span>
      {children ?? (
        <span className="flex min-w-0 items-baseline justify-between gap-2 text-xs text-text-2">
          <span className="min-w-0 truncate">{moved ? <span className="text-text">{moved}. </span> : null}{line}</span>
          <span className="shrink-0">{age}</span>
        </span>
      )}
    </>
  );
  return (
    <li data-flow-item={item.id} data-moved={moved ? "" : undefined} className="min-w-0 [contain-intrinsic-size:auto_var(--wx-space-7)] [content-visibility:auto]">
      {item.opens ? <RowOpens opens={item.opens} says={says} onOpen={d.onOpen} className={look}>{inside}</RowOpens> : <span data-row="" tabIndex={-1} className={look}>{inside}</span>}
    </li>
  );
}
const countOf = (n: number, step: FlowStep) => `${step.name}, ${n}`;

/** A step on the map is never narrower than this. With more of them than fit, the map takes a second line, so every step stays on the screen.
 * At this five steps take one line on the smallest phone, 320 wide, and a long name its second line. */
const STEP_LEAST = 59;
/** The biggest mark with which the fullest step still fits its part of the map. */
function markFor(most: number, room: number, tall: number): number {
  for (const s of [11, 8, 6, 4]) if (Math.ceil(most / Math.max(1, Math.floor((room + 2) / (s + 2)))) * (s + 2) <= tall) return s;
  return 3;
}
/** Past this many, a step's marks are one drawing: 500 parts of their own made one change back take 167 ms on a slow computer. */
const EACH_ITS_OWN = 120;
type MarkKind = "plain" | "moved" | "needs";
const INKS: Record<MarkKind, string> = { plain: "fill-bg-2 stroke-text-3", moved: "fill-text stroke-text", needs: "fill-attn stroke-attn" };
/** Among many, small dots in full ink hide a small diamond. So there they are quieter, and what needs a person stands out. */
const QUIET: Record<MarkKind, string> = { ...INKS, moved: "fill-text-3" };
/** A shape for each, so nobody needs the color: a diamond needs a person, a dot moved, and an empty square did neither. */
const SHAPES: Record<MarkKind, (x: number, y: number, s: number) => string> = {
  plain: (x, y, s) => `M${x + 0.5} ${y + 0.5}h${s - 1}v${s - 1}h${1 - s}z`,
  moved: (x, y, s) => `M${x} ${y + s / 2}a${s / 2} ${s / 2} 0 1 0 ${s} 0a${s / 2} ${s / 2} 0 1 0 ${-s} 0z`,
  needs: (x, y, s) => `M${x + s / 2} ${y - 0.5}l${s / 2 + 0.5} ${s / 2 + 0.5}l${-s / 2 - 0.5} ${s / 2 + 0.5}l${-s / 2 - 0.5} ${-s / 2 - 0.5}z`,
};
export const Mark = ({ kind, size = 9, id }: { kind: MarkKind; size?: number; id?: string }) => (
  <svg aria-hidden="true" data-map-item={id} data-map-mark={kind} width={size} height={size} className="shrink-0 overflow-visible">
    <path d={SHAPES[kind](0, 0, size)} className={INKS[kind]} strokeWidth={kind === "plain" ? 1 : 0} />
  </svg>
);
/** All of a step's marks as one drawing. `kinds` is a letter for each, so a step nothing changed in is not drawn again. */
const Marks = memo(function Marks({ kinds, size, across }: { kinds: string; size: number; across: number }) {
  const all = [...kinds];
  const d = (k: MarkKind) => all.map((x, n) => (x === k[0] ? SHAPES[k]((n % across) * (size + 2), Math.floor(n / across) * (size + 2), size) : "")).join("");
  return (
    <svg data-map-marks={all.length} width={across * (size + 2)} height={Math.ceil(all.length / across) * (size + 2)} className="overflow-visible">
      {(Object.keys(INKS) as MarkKind[]).map((k) => <path key={k} d={d(k)} className={QUIET[k]} strokeWidth={k === "plain" ? 1 : 0} />)}
    </svg>
  );
});
/** A finger that went this share of the width, or this fast in px a ms, turns the page. */
const FAR = 0.25;
const FAST = 0.4;
/**
 * One page at a time, turned by a finger. Only the page in view is drawn. It follows the finger, and turns or goes back when it lets go. The
 * browser's own sideways scroll did this at first, and a press while it still settled could end on another step. Up and down stays the browser's:
 * what scrolls inside says pan-y too, or a swipe to the right is the browser's own Back.
 */
function useTurned(page: number, last: number, turn: (to: number) => void) {
  const sheet = useRef<HTMLDivElement>(null);
  const was = useRef(page);
  const finger = useRef<{ x: number; y: number; at: number; on: boolean } | null>(null);
  useLayoutEffect(() => {
    const by = page - was.current;
    was.current = page;
    const how = travels();
    if (by && how) sheet.current?.animate([{ transform: `translateX(${by > 0 ? 40 : -40}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], how);
  }, [page]);
  const put = (x: number) => {
    if (sheet.current) sheet.current.style.transform = x ? `translateX(${x}px)` : "";
  };
  const back = (x: number) => {
    put(0);
    const how = travels();
    if (x && how) sheet.current?.animate([{ transform: `translateX(${x}px)` }, { transform: "none" }], how);
  };
  const hand = {
    onPointerDown: (e: PointerEvent) => {
      finger.current = e.pointerType === "mouse" || !e.isPrimary ? null : { x: e.clientX, y: e.clientY, at: e.timeStamp, on: false };
    },
    onPointerMove: (e: PointerEvent) => {
      const f = finger.current;
      if (!f) return;
      const x = e.clientX - f.x;
      if (!f.on) {
        if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(e.clientY - f.y) * 1.5) return;
        f.on = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      // Past the first or the last page it gives a little, so a person feels the end.
      put((x > 0 && page === 0) || (x < 0 && page === last) ? x / 4 : x);
    },
    onPointerUp: (e: PointerEvent) => {
      const f = finger.current;
      finger.current = null;
      if (!f?.on) return;
      const x = e.clientX - f.x;
      const to = page + (x < 0 ? 1 : -1);
      const goes = Math.abs(x) > e.currentTarget.clientWidth * FAR || Math.abs(x) / Math.max(1, e.timeStamp - f.at) > FAST;
      if (goes && to >= 0 && to <= last) {
        put(0);
        turn(to);
      } else back(to < 0 || to > last ? x / 4 : x);
    },
    onPointerCancel: () => {
      if (finger.current?.on) back(0);
      finger.current = null;
    },
  };
  return { sheet, hand };
}

/** Every step with its count and a mark for each item. */
export function StepMap(d: Draws) {
  const { stood, page, onPage, wide, goes } = d;
  const { steps } = stood;
  const lines = Math.ceil(steps.length / Math.max(1, Math.floor(wide / STEP_LEAST)));
  const across = Math.ceil(steps.length / lines);
  const room = wide / across - 12;
  const s = markFor(Math.max(...steps.map((x) => x.items.length)), room, lines > 1 ? 32 : 60);
  const count = steps.reduce((sum, x) => sum + x.items.length, 0);
  const kind = (i: Stood): MarkKind => (needsPerson(i.stay) ? "needs" : d.moved(i) ? "moved" : "plain");
  return (
    <div role="group" aria-label={`${d.name}, every step`} data-map-lines={lines} style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }} className="grid max-h-[calc(var(--wx-space-7)*4)] overflow-y-auto">
      {steps.map(({ step, items }, n) => {
        const needs = items.filter((i) => needsPerson(i.stay)).length;
        const on = !goes && n + 1 === page;
        const bare = !!goes && !items.length;
        return (
          <button key={step.id} type="button" data-map-step={step.id} aria-pressed={goes ? undefined : on} aria-disabled={bare || undefined} aria-label={`${countOf(items.length, step)}${needs ? `, ${needs} ${needs === 1 ? "needs" : "need"} a person` : ""}`} onClick={() => (bare ? undefined : goes ? goes(step.id) : onPage(on ? 0 : n + 1))} className={cx("wx-ring-in row-span-3 grid min-w-0 grid-rows-subgrid gap-0 rounded-sm border px-1 pt-1 pb-2 text-left text-xs", on ? "border-border-2 bg-surface text-text" : "border-transparent text-text-2")}>
            {/* A name takes a second line before it is cut, and then the counts beside it still stand in one line. */}
            <span className={cx("line-clamp-2 break-words", on && "font-label")}>{step.name}</span>
            <span className="font-num text-sm">{items.length}</span>
            <span aria-hidden="true" className={cx("mt-1 flex flex-wrap content-start gap-[calc(var(--wx-line)*2)]", lines === 1 && d.plays && "min-h-[calc(var(--wx-space-5)+var(--wx-space-1))]")}>
              {count > EACH_ITS_OWN ? <Marks kinds={items.map((i) => kind(i)[0]).join("")} size={s} across={Math.max(1, Math.floor((room + 2) / (s + 2)))} /> : items.map((i) => <Mark key={i.item.id} id={i.item.id} kind={kind(i)} size={s} />)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The list: what needs a person and what moved, or one step. A swipe goes to the next. */
export function StepList(d: Draws) {
  const { stood, page, onPage } = d;
  const { steps } = stood;
  const { sheet, hand } = useTurned(page, steps.length, onPage);
  const count = steps.reduce((sum, x) => sum + x.items.length, 0);
  const open = steps[page - 1];
  return (
    <div data-flow-drawn="map" data-map-pages="" {...hand} className="h-full min-h-0 touch-pan-y overflow-hidden">
      <div ref={sheet} className="h-full">
        {open ? (
          <section aria-label={countOf(open.items.length, open.step)} className="grid h-full grid-rows-[auto_minmax(0,1fr)] gap-1">
            <div className="flex items-center gap-2">
              <h3 className="m-0 min-w-0 flex-1 truncate text-sm font-label">
                {open.step.name} <span className="font-num text-xs font-normal text-text-2">{open.items.length}</span>
              </h3>
              {/* Row L1: the two names stand on the words they change. On a phone only a step's list shows those words. */}
              {d.twoWays ? <BasicOrDetail of="the items" /> : null}
              <Button className="shrink-0" onClick={d.onEvery}>
                Every step
              </Button>
            </div>
            <ul key={open.step.id} data-flow-step={open.step.id} data-scroll-region="" className="m-0 grid min-h-0 touch-pan-y list-none content-start gap-1 overflow-y-auto p-0">
              {open.items.length ? open.items.map((i) => <Item key={i.item.id} i={i} d={d} />) : <li className="py-2 text-sm text-text-2">Nothing is here.</li>}
            </ul>
          </section>
        ) : (
          <div data-flow-step="" data-scroll-region="" className="h-full touch-pan-y overflow-y-auto">
            <ByNeed d={d} short={count > SHORT} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Past this many the first list leaves out what neither needs anyone nor moved: each is in its step, one press away. */
const SHORT = 30;
/** And of what moved it names this many. */
const MOST_MOVED = 40;
type Row = { i: Stood; n: number; name: string };
/** How far along an item is, as a small bar with a part for each step, then its step in words, and where it came from. */
function HowFar({ row, d }: { row: Row; d: Draws }) {
  const { i, n, name } = row;
  const moved = d.moved(i);
  const ink = needsPerson(i.stay) ? "bg-attn" : moved ? "bg-text" : "bg-text-2";
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs">
      <span aria-hidden="true" className="flex w-[30%] shrink-0 gap-px">
        {d.stood.steps.map((s, k) => (
          <span key={s.step.id} className={cx("h-[calc(var(--wx-line)*5)] flex-1 rounded-full", k === n ? ink : k < n ? "bg-text-3" : "border border-border-2")} />
        ))}
      </span>
      <span className="min-w-0 truncate">
        {name}
        {moved ? <span className="text-text-2">, {moved[0]?.toLowerCase()}{moved.slice(1)}</span> : null}
      </span>
      <span className="ml-auto shrink-0 text-text-2">{stands(i.since, d.shown ?? d.f.now)}</span>
    </span>
  );
}
/** What needs a person, what moved, and the rest, each named with its step. What nobody knows the place of is last, with the app's own reason. */
function ByNeed({ d, short }: { d: Draws; short: boolean }) {
  const all = d.stood.steps.flatMap((s, n) => s.items.map((i): Row => ({ i, n, name: s.step.name })));
  const needs = all.filter((x) => needsPerson(x.i.stay));
  const came = all.filter((x) => !needsPerson(x.i.stay) && d.moved(x.i)).sort((x, y) => y.i.since - x.i.since);
  const rest = all.filter((x) => !needsPerson(x.i.stay) && !d.moved(x.i));
  const named = short ? came.slice(0, MOST_MOVED) : came;
  const left = short ? rest.length + came.length - named.length : 0;
  const lost = d.stood.unknown;
  const first = { name: "Needs a person", mark: "needs" as const, n: needs.length, of: needs };
  const then = { name: "Moved", mark: "moved" as const, n: came.length, of: named };
  // At now, what needs a person is first. A person who goes back looks for what moved, and under the rest it was out of sight on a phone.
  const groups = [
    ...(d.shown === null ? [first, then] : [then, first]),
    { name: needs.length || came.length ? "The rest" : "All of them", mark: "plain" as const, n: rest.length, of: short ? [] : rest },
    { name: "Not known then", mark: null, n: lost.length, of: lost.map((i): Row => ({ i, n: -1, name: keptStay(i.stay) ? "" : i.stay.notKept })) },
  ].filter((g) => g.of.length);
  if (!groups.length && !left) return <p className="m-0 py-2 text-sm text-text-2">Nothing was here yet.</p>;
  return (
    <>
      {groups.map((g) => (
        <section key={g.name} aria-label={`${g.name}, ${g.n}`} className="pb-3">
          <h3 className="sticky top-0 z-10 m-0 -mb-px flex items-center gap-2 bg-bg pb-2 pl-px text-xs font-label text-text-2">
            {g.mark ? <Mark kind={g.mark} /> : null}
            <span>
              {g.name} <span className="font-num">{g.n}</span>
            </span>
          </h3>
          {/* A line of its own over the first card, so the name that stays over the list never covers its edge between two pixels. */}
          <ul className="m-0 grid list-none gap-1 p-0 pt-[calc(var(--wx-line)*2)]">
            {g.of.map((row) => (
              <Item key={row.i.item.id} i={row.i} d={d}>
                {row.n < 0 ? <span className="text-xs text-text-2">{row.name}</span> : <HowFar row={row} d={d} />}
              </Item>
            ))}
          </ul>
        </section>
      ))}
      {left ? (
        <p className="m-0 flex flex-wrap items-center gap-x-2 pb-3 text-sm text-text-2">
          {left} more, each in its step.
          <Button onClick={d.toSteps}>Steps</Button>
        </p>
      ) : null}
    </>
  );
}
