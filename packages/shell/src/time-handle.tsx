import { Button, cx } from "@wxbase/ui";
import { type ComponentProps, type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { changeAfter, changeBefore, marksOf, saidAt, shareOf, type Shown } from "./flow-time";

// Step 2.52, row S20. Going back in time, by Nate's pick on play-drag, Dec 29: "A handle under the drawing", with "Handle with buttons at
// the bottom for precision - simple <> chevrons work." A Flow and a run have the same one.

/** The time a handle covers: how far back it goes, now, and each moment something changed. */
export type Span = { from: number; now: number; changes: readonly number[] };
const percent = (at: Span, t: number): string => `${shareOf(at, t) * 100}%`;
/** So near its end, a hand means now. */
const NOW_FROM = 0.994;
const timeAt = (at: Span, share: number): Shown => (share >= NOW_FROM ? null : at.from + Math.max(0, share) * (at.now - at.from));

/**
 * What starts a play. While that play goes the same button stops it, at the same width, so nothing on the page moves and the keyboard's
 * place is kept.
 */
export function PlayButton({ says, playing, onPlay, onStop, ...rest }: { says: string; playing: boolean; onPlay: () => void; onStop: () => void } & Omit<ComponentProps<typeof Button>, "onPlay" | "onClick" | "children">) {
  return (
    <Button {...rest} onClick={playing ? onStop : onPlay}>
      {playing ? (
        <span className="grid justify-items-center">
          <span className="invisible col-start-1 row-start-1">{says}</span>
          <span className="col-start-1 row-start-1">Stop</span>
        </span>
      ) : (
        says
      )}
    </Button>
  );
}

/** How long each moment of a play stands. */
export const MOMENT_MS = 420;
/** A play: the moments still to come, one after another. `show` puts one on the page. */
export function usePlay(show: (t: Shown) => void) {
  const [left, setLeft] = useState<readonly Shown[] | null>(null);
  const now = useRef(show);
  useEffect(() => {
    now.current = show;
  });
  useEffect(() => {
    if (!left) return undefined;
    const t = setTimeout(() => {
      const [next = null, ...rest] = left;
      now.current(next);
      setLeft(rest.length ? rest : null);
    }, MOMENT_MS);
    return () => clearTimeout(t);
  }, [left]);
  return { playing: left !== null, start: (moments: readonly Shown[]) => setLeft(moments), stop: () => setLeft(null) };
}

/** How wide a part is, as it changes. */
export function useWide(): [number, (el: HTMLElement | null) => (() => void) | undefined] {
  const [wide, setWide] = useState(0);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return undefined;
    setWide(el.clientWidth);
    const o = new ResizeObserver(() => setWide(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [wide, ref];
}

/** The hours, days or dates along a line of time. A screen reader is told each time where it matters, so it skips these. */
export function TimeMarks({ at, className }: { at: Span; className?: string }) {
  const [wide, ref] = useWide();
  return (
    <span ref={ref} aria-hidden="true" className={cx("relative block h-4 overflow-hidden text-xs text-text-2", className)}>
      {marksOf(at, wide).map((m) => (
        <span key={m.at} style={{ left: percent(at, m.at) }} className="absolute top-0 whitespace-nowrap">
          {m.says}
        </span>
      ))}
    </span>
  );
}

const Chevron = ({ to }: { to: "before" | "after" }) => (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4">
    <path d={to === "before" ? "M10 3 5 8l5 5" : "m6 3 5 5-5 5"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

/** One change earlier or later. At its end it stays and can be focused, so a person who pressed their way there is not thrown out of it. */
export function TimeStep({ to, at, shown, go, className }: { to: "before" | "after"; at: Span; shown: Shown; go: (t: Shown) => void; className?: string }) {
  const ends = to === "before" ? shown !== null && shown <= at.from : shown === null;
  return (
    <Button data-time-step={to} aria-label={to === "before" ? "One change earlier" : "One change later"} aria-disabled={ends || undefined} onClick={() => (ends ? undefined : go(to === "before" ? changeBefore(at, shown) : changeAfter(at, shown)))} className={cx("aria-disabled:cursor-not-allowed aria-disabled:opacity-50", className ?? "px-2")}>
      <Chevron to={to} />
    </Button>
  );
}

/** One small mark for each change. One line drawn once, since a busy month has thousands. */
const ChangeMarks = ({ at }: { at: Span }) => (
  <svg aria-hidden="true" viewBox="0 0 1000 8" preserveAspectRatio="none" className="absolute inset-x-0 top-1/2 h-2 w-full -translate-y-1/2 overflow-visible text-text-3">
    <path d={[...new Set(at.changes.map((c) => Math.round(shareOf(at, c) * 1000)))].map((x) => `M${x} 0V8`).join("")} stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" fill="none" />
  </svg>
);

/** The line of time and the handle on it. A drag, the arrow keys, Home and End all move it. */
export function TimeTrack({ at, shown, says, go, big = false }: { at: Span; shown: Shown; says: string; go: (t: Shown) => void; big?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const share = shown === null ? 1 : shareOf(at, shown);
  const drag = (e: PointerEvent) => {
    const box = track.current?.getBoundingClientRect();
    if (box?.width) go(timeAt(at, (e.clientX - box.left) / box.width));
  };
  const key = (e: KeyboardEvent) => {
    const to: Record<string, () => Shown> = {
      // In quotes, since the check of the page of keys reads them so.
      "ArrowLeft": () => changeBefore(at, shown),
      "ArrowDown": () => changeBefore(at, shown),
      "ArrowRight": () => changeAfter(at, shown),
      "ArrowUp": () => changeAfter(at, shown),
      Home: () => at.from,
      End: () => null,
    };
    const step = to[e.key];
    if (!step || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    go(step());
  };
  return (
    <div
      ref={track}
      data-time-track=""
      onPointerDown={(e) => {
        if (e.button) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        thumb.current?.focus({ preventScroll: true });
        drag(e);
      }}
      onPointerMove={(e) => (e.currentTarget.hasPointerCapture(e.pointerId) ? drag(e) : undefined)}
      className="relative h-6 cursor-pointer touch-none max-desk:h-[var(--wx-press-area)]"
    >
      <span className="absolute inset-x-0 top-1/2 h-px bg-border-2" />
      <ChangeMarks at={at} />
      <div
        ref={thumb}
        role="slider"
        tabIndex={0}
        aria-label="The time shown"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={says}
        onKeyDown={key}
        style={{ left: `${share * 100}%` }}
        className={cx("absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-text bg-surface", big ? "h-6 w-5" : "h-5 w-4")}
      />
    </div>
  );
}

/**
 * The handle, its marks, and a button at each side of the time. `columns` lines it up with what it is under. `marks`: whether it says the
 * days itself, since a drawing over it may say them already. `end` goes after the buttons, where it is narrow.
 */
type HandleProps = { at: Span; shown: Shown; go: (t: Shown) => void; marks: boolean; columns?: string | undefined; wide: boolean; says?: ((t: number) => string) | undefined; end?: ReactNode };
export function TimeHandle({ at, shown, go, marks, columns, wide, says: say, end }: HandleProps) {
  const share = shown === null ? 1 : shareOf(at, shown);
  const says = shown === null ? "Now" : say ? say(shown) : saidAt(shown, at.now);
  const steps: ReactNode = (
    <div className="flex shrink-0 items-center gap-1">
      <TimeStep to="before" at={at} shown={shown} go={go} />
      <TimeStep to="after" at={at} shown={shown} go={go} />
      {wide ? null : <span className="pl-2 text-xs text-text-2">Each small mark is a change.</span>}
      {end ? <span className="ml-auto">{end}</span> : null}
    </div>
  );
  return (
    <div data-time-handle="" className={cx("grid gap-y-1", wide ? "items-end" : "grid-cols-[minmax(0,1fr)]", columns ?? (wide && "grid-cols-[auto_minmax(0,1fr)] gap-x-3"))}>
      {wide ? <div className="flex justify-end">{steps}</div> : null}
      <div className={cx("grid min-w-0 gap-1", !columns && "px-2")}>
        <div className="relative h-5 text-xs">
          {wide && share > 0.6 ? <span className="absolute left-0 text-text-2">{shown === null ? "Drag to go back. Each small mark is a change." : ""}</span> : null}
          <span aria-hidden="true" style={{ left: `${share * 100}%` }} className={cx("absolute whitespace-nowrap", share > 0.8 ? "-translate-x-full" : share < 0.2 ? "" : "-translate-x-1/2")}>
            {says}
          </span>
        </div>
        <TimeTrack at={at} shown={shown} says={says} go={go} />
        {marks ? <TimeMarks at={at} /> : null}
      </div>
      {wide ? null : steps}
    </div>
  );
}
