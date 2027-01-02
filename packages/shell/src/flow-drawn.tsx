import { type FlowItem, keptStay, type Ref, type Stay } from "@wxbase/contracts";
import { cx } from "@wxbase/ui";
import { memo, type ReactNode, useCallback, useLayoutEffect, useState } from "react";
import { cameFrom, type FlowTimes, needsPerson, saidAt, shareOf, type Shown, type Standing, type Stood, upTo } from "./flow-time";
import { RowOpens } from "./outside";
import { readAs, useReads } from "./reads";
import { TimeMarks } from "./time-handle";
import { StageTag, stageWords } from "./work";

// Step 2.51, row S14: a Flow's two drawings. By step it is a line of steps, with each item in the one it stands in. By time it is a row for
// each item, with time across. Both are one list of steps in order that holds items in order, so nothing is learned twice.

export type FlowOpens = (r: Ref, from?: DOMRect) => void;
/** Row S12: three sizes of the same item, so every one stays on the screen however many there are. All steps change together. */
export type Size = "full" | "name" | "mark";

/** An item, pressed as a row is. One that opens nothing is still reached by the arrow keys, so it is heard. */
function Pressed({ item, says, plain, onOpen, className, children }: { item: FlowItem; says: string; plain?: boolean; onOpen: FlowOpens; className: string; children: ReactNode }) {
  if (item.opens)
    return (
      <RowOpens opens={item.opens} says={says} onOpen={onOpen} className={cx("wx-ring-in", className)}>
        {children}
      </RowOpens>
    );
  return (
    <span data-row="" tabIndex={-1} {...(plain ? { role: "img", "aria-label": says } : {})} className={cx("wx-ring-in", className)}>
      {children}
    </span>
  );
}

/** What is said of an item: its name, its line, where it came from after a play, and what it needs. */
const saysOf = (item: FlowItem, line: string | undefined, moved: string | null, stay: Stay): string =>
  [item.label, line, moved, needsPerson(stay) && keptStay(stay) && stay.stage ? stageWords[stay.stage] : null].filter(Boolean).join(", ");

const Needs = ({ stay }: { stay: Stay }) => (needsPerson(stay) && keptStay(stay) && stay.stage ? <StageTag stage={stay.stage} /> : null);

type InStep = { item: FlowItem; stay: Stay; size: Size; moved: string | null; onOpen: FlowOpens };
/** One item in its step. It is drawn again only when something of it changed, since a full Flow has 500 and a drag asks many times a second. */
const InItsStep = memo(function InItsStep({ item, stay, size, moved, onOpen }: InStep) {
  const line = readAs(useReads(), item.line, item.detail);
  const needs = needsPerson(stay);
  const square = size === "mark" && !needs;
  const says = saysOf(item, line, moved, stay);
  return (
    <li data-flow-item={item.id} data-moved={moved ? "" : undefined} data-says={square ? [item.label, moved ?? line].filter(Boolean).join(". ") : undefined} className={cx("min-w-0", size === "mark" && !square && "basis-full")}>
      {square ? (
        <Pressed item={item} says={says} plain onOpen={onOpen} className={cx("block size-5 rounded-sm border hover:border-text", moved ? "border-text bg-text-3" : "border-border-2 bg-surface")}>
          {null}
        </Pressed>
      ) : (
        <Pressed item={item} says={says} onOpen={onOpen} className={cx("grid w-full min-w-0 justify-items-start gap-px rounded-sm border bg-surface px-2 py-1 text-sm hover:border-text", needs ? "border-attn" : "border-border-2")}>
          <span className="max-w-full truncate">{item.label}</span>
          {moved || (size === "full" && line) ? <span className={cx("max-w-full truncate text-xs", moved ? "text-text" : "text-text-2")}>{moved ?? line}</span> : null}
          <Needs stay={stay} />
        </Pressed>
      )}
    </li>
  );
});

type Drawn = { f: FlowTimes; standing: Standing; shown: Shown; since: number | null; name: string; onOpen: FlowOpens };
const movedOf = ({ f, shown, since }: Pick<Drawn, "f" | "shown" | "since">, i: Stood): string | null => (since === null ? null : cameFrom(f, i, since, shown));

/** How tall each part of an item is, in the size of the stage's words. A test keeps these true: no step may scroll in the first two sizes. */
const TALL = { full: 3.5, name: 2.25, tag: 1.6, moved: 1.3, gap: 0.3 };
/** The biggest size at which every step fits, whole. Row S12. */
export function sizeFor(d: Pick<Drawn, "f" | "standing" | "shown" | "since">, room: number, em: number): Size {
  const fits = (size: "full" | "name") =>
    d.standing.steps.every(({ items }) => {
      const each = TALL[size] + TALL.gap;
      if (items.length * each * em > room) return false;
      const more = items.reduce((n, i) => n + (needsPerson(i.stay) ? TALL.tag : 0) + (size === "name" && movedOf(d, i) ? TALL.moved : 0), 0);
      return (items.length * each + more) * em <= room;
    });
  return fits("full") ? "full" : fits("name") ? "name" : "mark";
}

/** By step. `wide` is a step that was pressed to show every name, where the items are squares. */
export function ByStep({ size, wide, onWide, ...d }: Drawn & { size: Size; wide: string | null; onWide: (step: string | null) => void }) {
  const { standing, onOpen } = d;
  return (
    <ol aria-label={`${d.name}, by step`} data-flow-drawn="step" data-size={size} style={{ gridTemplateColumns: standing.steps.map(({ step }) => `minmax(0,${step.id === wide && size === "mark" ? 2 : 1}fr)`).join(" ") }} className="m-0 grid h-full min-h-0 list-none grid-rows-[minmax(0,1fr)] gap-2 p-0">
      {standing.steps.map(({ step, items }) => {
        const drawn = size === "mark" && wide === step.id ? "name" : size;
        return (
          <li key={step.id} data-flow-step={step.id} aria-label={`${step.name}, ${items.length}`} className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] gap-2">
            <h3 className="m-0 flex items-baseline gap-2 border-b border-border-2 pb-1 text-sm font-label">
              {size === "mark" ? (
                <button type="button" aria-pressed={wide === step.id} title={wide === step.id ? "Close this step again" : "Show every name in this step"} onClick={() => onWide(wide === step.id ? null : step.id)} className="wx-btn wx-opens min-w-0 text-left">
                  <span className="block truncate">{step.name}</span>
                </button>
              ) : (
                <span className="min-w-0 truncate">{step.name}</span>
              )}
              <span className="font-num text-xs text-text-2">{items.length}</span>
            </h3>
            <ul data-scroll-region="" className={cx("m-0 min-h-0 list-none overflow-auto p-0", drawn === "mark" ? "flex flex-wrap content-start gap-1" : "grid content-start gap-1")}>
              {items.map((i) => (
                <InItsStep key={i.item.id} item={i.item} stay={i.stay} size={drawn} moved={movedOf(d, i)} onOpen={onOpen} />
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

/* By time. */

/** The columns every row and the handle under it share: the name, then time across. On a narrow stage the name goes over its line. */
export const TIME_COLUMNS = "grid-cols-[calc(var(--wx-space-7)*5)_minmax(0,1fr)] gap-x-2 @max-wide:grid-cols-[minmax(0,1fr)]";

/**
 * Which rows are near what is on the screen. A Flow may have 10,000 stays, and only those a person can see are drawn, so a drag stays quick.
 * One watcher for all of them, with no React in it.
 */
function rowsInSight() {
  const told = new Map<Element, (near: boolean) => void>();
  /** The lengths that end at the time shown, and where that is. */
  const lasts = new Set<HTMLElement>();
  let end = "100%";
  let eye: IntersectionObserver | null = null;
  return {
    /**
     * The time shown moved. It is set on each length that ends there, and on nothing over them: a style set on the whole list goes down to
     * every part of it, and with 500 items that took 60 of the 100 ms a step may take.
     */
    endAt(share: number) {
      end = `${share * 100}%`;
      for (const el of lasts) el.style.setProperty("--wx-flow-at", end);
    },
    last(el: HTMLElement | null) {
      if (!el) return undefined;
      lasts.add(el);
      el.style.setProperty("--wx-flow-at", end);
      return () => void lasts.delete(el);
    },
    box(el: HTMLElement | null) {
      if (!el) return undefined;
      const mine = new IntersectionObserver((seen) => {
        for (const e of seen) told.get(e.target)?.(e.isIntersecting);
      }, { root: el, rootMargin: "50% 0px" });
      eye = mine;
      for (const row of told.keys()) mine.observe(row);
      return () => {
        mine.disconnect();
        if (eye === mine) eye = null;
      };
    },
    row(el: HTMLElement | null, tell: (near: boolean) => void) {
      if (!el) return undefined;
      told.set(el, tell);
      eye?.observe(el);
      return () => {
        told.delete(el);
        eye?.unobserve(el);
      };
    },
  };
}
type Sight = ReturnType<typeof rowsInSight>;
/** This many rows are drawn whole at once, before the watcher has said a word. */
const FIRST_ROWS = 40;

type Lengths = { item: FlowItem; times: readonly number[]; count: number; from: number; now: number; name: (step: string) => string };
/** Each stay as a length of time. The last one ends at the time shown, by a style of its own, so a drag draws no row again. */
function StayLengths({ item, times, count, from, now, name, ends }: Lengths & { ends: Sight["last"] }) {
  const at = { from, now };
  return item.stays.slice(0, count).map((stay, i) => {
    const left = shareOf(at, times[i] ?? from) * 100;
    const next = i + 1 < count ? times[i + 1] : undefined;
    const end = next === undefined ? "var(--wx-flow-at)" : `${shareOf(at, next) * 100}%`;
    const kept = keptStay(stay);
    return (
      <span
        key={stay.from}
        ref={next === undefined ? ends : undefined}
        data-stay={kept ? stay.step : ""}
        style={{ left: `min(${left}%, calc(${end} - var(--wx-space-2)))`, width: `calc(${end} - ${left}%)` }}
        className={cx(
          "absolute inset-y-0 flex min-w-2 flex-wrap overflow-hidden rounded-sm border text-xs",
          !kept ? "border-dashed border-border-2 text-text-2" : next === undefined ? (needsPerson(stay) ? "border-attn bg-surface text-attn" : "border-text-2 bg-bg-2 text-text") : "border-border bg-bg-2 text-text-2",
        )}
      >
        {/* A name that does not fit goes to a line of its own, and that line is cut. So a length says its step whole, or not at all. */}
        <span className="h-full w-0" />
        <span className="flex h-full items-center px-1 whitespace-nowrap">{kept ? name(stay.step) : "Not known"}</span>
      </span>
    );
  });
}
/** The same, in words, for a screen reader. */
const lengthsSaid = ({ item, times, count, now, name }: Lengths): string =>
  item.stays
    .slice(0, count)
    .map((stay, i) => {
      const from = saidAt(times[i] ?? now, now);
      const to = i + 1 < count ? `to ${saidAt(times[i + 1] ?? now, now)}` : null;
      const what = keptStay(stay) ? name(stay.step) : "Where it was is not known,";
      return `${what} ${to ? `${from} ${to}` : `since ${from}`}.${keptStay(stay) ? "" : ` ${stay.notKept}`}`;
    })
    .join(" ");

type InTime = Lengths & { stay: Stay; moved: string | null; first: boolean; inSight: Sight["row"]; ends: Sight["last"]; onOpen: FlowOpens };
const InTimeRow = memo(function InTimeRow({ stay, moved, first, inSight, ends, onOpen, ...d }: InTime) {
  const { item } = d;
  const [near, setNear] = useState(first);
  const ref = useCallback((el: HTMLElement | null) => inSight(el, setNear), [inSight]);
  const line = readAs(useReads(), item.line, item.detail);
  const why = keptStay(stay) ? null : stay.notKept;
  return (
    <li ref={ref} data-flow-item={item.id} data-moved={moved ? "" : undefined} data-says={[item.label, line].filter(Boolean).join(". ")} className="relative mb-1 [contain-intrinsic-size:auto_calc(var(--wx-space-5)+var(--wx-space-1))] [content-visibility:auto]">
      <Pressed item={item} says={saysOf(item, line, moved, stay)} onOpen={onOpen} className={cx("grid w-full items-center pr-5 text-sm @max-wide:gap-px", TIME_COLUMNS)}>
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{item.label}</span>
          <span className="shrink-0"><Needs stay={stay} /></span>
          {moved ?? why ? <span className={cx("text-xs", moved ? "shrink-0" : "truncate text-text-2")}>{moved ?? why}</span> : null}
        </span>
        <span className="relative block h-5">{near ? <StayLengths {...d} ends={ends} /> : null}</span>
      </Pressed>
      {near ? <span className="sr-only">{lengthsSaid(d)}</span> : null}
    </li>
  );
});

/** By time: the same steps in the same order, a row for each item, and what is not known in a group of its own. */
export function ByTime(d: Drawn) {
  const { f, standing, shown, onOpen } = d;
  const [{ box, row: inSight, last: ends, endAt }] = useState(rowsInSight);
  const { steps } = f;
  const name = (id: string) => steps.find((s) => s.id === id)?.name ?? id;
  const t = shown ?? f.now;
  const share = shareOf(f, t);
  useLayoutEffect(() => endAt(share), [endAt, share]);
  const groups = [...standing.steps.map(({ step, items }) => ({ id: step.id, name: step.name, items })), { id: "", name: "Not known then", items: standing.unknown }].filter((g) => g.items.length);
  const before = groups.map((_, n) => groups.slice(0, n).reduce((sum, g) => sum + g.items.length, 0));
  return (
    <div ref={box} data-flow-drawn="time" data-scroll-region="" className="h-full min-h-0 overflow-auto">
      <div className={cx("sticky top-0 z-10 grid bg-bg pr-5 pb-1", TIME_COLUMNS)}>
        <span className="@max-wide:hidden" />
        <TimeMarks at={f} />
      </div>
      <ol aria-label={`${d.name}, by time`} className="m-0 list-none p-0">
        {groups.map((g, n) => (
          <li key={g.id} data-flow-step={g.id} aria-label={`${g.name}, ${g.items.length}`} className="pb-3">
            <h3 className="m-0 pb-1 text-xs font-label text-text-2">
              {g.name} <span className="font-num">{g.items.length}</span>
            </h3>
            {/* A plain list, not a grid: a grid measures each of its hundreds of rows again when one of them moves. */}
            <ul className="m-0 list-none p-0">
              {g.items.map((i, k) => (
                <InTimeRow key={i.item.id} item={i.item} times={i.times} count={upTo(i.times, t)} stay={i.stay} from={f.from} now={f.now} name={name} moved={movedOf(d, i)} first={(before[n] ?? 0) + k < FIRST_ROWS} inSight={inSight} ends={ends} onOpen={onOpen} />
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
