import { frameWidths } from "@wxbase/tokens";
import { Count, cx } from "@wxbase/ui";
import { type CSSProperties, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useId, useRef, useState } from "react";
import { moreRef } from "./more-right";
import { SwapButton } from "./bars";
import { Edge } from "./edge";
import { type Columns, columnLimits, fitColumns } from "./geometry";
import { GlanceCorner, ROUND_THE_CORNER } from "./glance-corner";
import { KeysPage } from "./keys";
import { needsWords } from "./needs";
import { useOnPhone, usePhone } from "./phone";
import { onLeaveRail, onShowRail, railView, useRailView } from "./rail-view";
import { FilterMenu } from "./filter-menu";
import type { MicKeyId, StripWay } from "./settings";
import { askSheet } from "./ask-sheet";
import { useHoldToPeek } from "./hold";
import { FilterDoor, StageScrolls, StripSlot, StripWays } from "./strip";

/** The filter icon: three lines, each shorter. */
const filterIcon = (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4">
    <path d="M2 4h12M4.5 8h7M7 12h2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" />
  </svg>
);

/** What waits for a yes, as The work's count says it. Row S15. */
const yours = { one: "waits for your yes", other: "wait for your yes" };

/**
 * A phone's bottom row, watched, so the rail rises from just above it and nothing covers it. Nate's Dec 7 handoff: the
 * rail "does not cover the bottom row. The ask box and The work stay in reach."
 */
function useHeight(el: HTMLElement | null) {
  const [h, setH] = useState(0);
  useEffect(() => {
    if (!el) return undefined;
    const watch = new ResizeObserver(() => setH(Math.ceil(el.getBoundingClientRect().height)));
    watch.observe(el);
    return () => watch.disconnect();
  }, [el]);
  return h;
}

/**
 * The layouts, as planning named them. Row S14, as amended Dec 4. Row S3: a port adds no page, so these are the whole set. The sixth, a Flow,
 * is step 2.51's, by the order Nate sent on Dec 29.
 */
export const layouts = [
  { id: "brief", name: "Brief" },
  { id: "collection", name: "Collection" },
  { id: "canvas", name: "Canvas" },
  { id: "run", name: "Run" },
  { id: "record", name: "Record" },
  { id: "flow", name: "Flow" },
] as const;
export type LayoutId = (typeof layouts)[number]["id"];

export type ShellProps = {
  layout: LayoutId;
  /** The rail: Pinned, Suggested, Current work. Row S1. Hidden on a phone, where the tabs stand in. */
  rail: ReactNode;
  top: ReactNode;
  /** The glance strip. It folds and opens. Row S4. */
  glance: ReactNode;
  /** The layout's frame. */
  stage: ReactNode;
  /** The tray and the ask box, at step 1.8. Row A1: in every layout. */
  dock: ReactNode;
  /** The side pane. Row S15: tucked to a strip, or open. */
  pane: ReactNode;
  /**
   * A phone's top row: Needs you, the app's places, and the person's pins, drawn from the same lists as the rail's.
   * Nate's Dec 7 handoff, his pick "Bottom corners": the places moved to the top row, and the tabs row is gone.
   */
  tabs: ReactNode;
  /** A phone's The work, at the bottom right: it opens and closes the side pane. Row S15: it shows what waits for a yes. */
  onPane?: (open: boolean) => void;
  /** How many things in the pane wait for a yes, for The work's count on a phone. Rows S15 and L4. */
  waiting?: number;
  /** Step 1.24: the strip's way, from the person's settings, row L1, and how to change it. */
  strip?: { way: StripWay; onWay: (way: StripWay) => void } | undefined;
  /**
   * Step 1.24: what the filter icon opens on this place. Nate on Dec 7: "user clicks/taps a filter icon - the menu w
   * toggle shows." strip: the place has a strip, so the menu's first row is its three ways. body: the place's own filters
   * and sort, after it. on: a filter is on, so the icon says so, in ink. A place with neither has no icon.
   */
  filter?: { strip: boolean; on: boolean; body?: ReactNode } | null | undefined;
  /** What floats over the stage, like an output blown up. Opening one never moves the layout, row S2. */
  floats?: ReactNode;
  /**
   * Row S16: the rail's and the pane's widths, when a person may drag them. Null is the tokens' widths.
   * Without onWidths, nothing can be dragged.
   */
  widths?: Columns | null;
  /** A drag, a key, or a reset. `done` is true when the person lets go, so the app can keep it. Null puts the tokens' widths back. */
  onWidths?: (w: Columns | null, done: boolean) => void;
  /** Whether the pane is open, so its edge can be dragged. A tucked pane has no edge. */
  paneOpen?: boolean;
  /** Row S19: whether the rail shows. Open until a person hides it. */
  railOpen?: boolean;
  /** Hides or shows the rail. The app keeps the choice per person. Without it, the rail cannot hide. */
  onRail?: (open: boolean) => void;
  /** The Needs you count. The rail's button carries it while the rail is hidden, so a decision never hides with it. */
  needs?: number;
  /**
   * Row S20: Back and Forward step the stage through the places this tab visited. On a desktop they sit with the rail's
   * button, open or hidden. On a phone, one Back at the left of the top bar, and no Forward.
   */
  steps?: { canBack: boolean; canForward: boolean; onBack: () => void; onForward: () => void };
  /**
   * Row S26, the swap. Traded, the work is in the wide middle and the place is in the side column, in its narrow form.
   * Both stay live, and the place is still the place. The side column tucks to a strip that names the place. On a
   * phone nothing changes: the pane already takes the screen.
   */
  trade?: { traded: boolean; sideOpen: boolean; place: string; onSide: (open: boolean) => void; onTrade: () => void };
  /** Row S26: while traded, what opens from the side column, as a sheet inside it, the way a phone does. */
  sideFloats?: ReactNode;
  /**
   * Step 1.35, row A1: the chat's size when it is at the stage, Split or Full. Then the stage does not scroll as one
   * page: the chat scrolls its lines, and in Split the place scrolls in its own column, row S12.
   */
  chatAt?: "split" | "full" | null;
  /**
   * Nate's pick on phone-chat-layer, Dec 8: "The chat is its own screen on a phone". Given on a phone while the chat is
   * open, it takes the stage under the top row, the strip steps away, and the bottom row is the chat's own foot, which
   * the dock draws. One layer at a time. A desktop ignores it.
   */
  phoneChat?: ReactNode;
  /** Step 1.56, Lines' door 17: the app leaves the dock's chat out, so the keys page does not list its key. */
  noChat?: boolean;
  /** Step 2.51: this app has a Flow, so the page that lists the keys has a Flow's keys too. */
  hasFlow?: boolean | undefined;
  /** Step 2.65: Needs you can show one thing at a time, so the page of keys lists its keys. */
  hasOne?: boolean | undefined;
  /** Step 1.72, row A8: the key that holds the mic, for the keys page to list. None: the page lists none. */
  micKey?: MicKeyId;
  /**
   * Step 1.62, row S14: the page's one top heading, the place's name. The shell draws it for a screen reader, first in
   * the page, unless the stage draws its own, as a record does with its title. Then give `headed`.
   */
  heading?: string | undefined;
  /** The stage draws the page's own h1, so the shell draws none. A phone's chat screen still gets the shell's. */
  headed?: boolean;
  /**
   * Step 1.85, row S14: no tab in a phone's top row names this place, so on a phone the page's heading is drawn, as its title.
   * On a desktop the top bar names it. Left out, the heading is for a screen reader alone, as before.
   */
  titled?: boolean;
};

/**
 * Step 1.62, row S14: which heading is the page's. One per page, never two: the stage's own when it draws one and is in
 * view, or else the shell's, naming the place. A phone's chat screen covers the stage, so it takes the shell's.
 */
export function shellHeading({ heading, headed = false, chatScreen = false }: { heading?: string | undefined; headed?: boolean; chatScreen?: boolean }): string | null {
  if (headed && !chatScreen) return null;
  return heading ?? null;
}

/**
 * Step 1.62, row S14: the first stop for Tab, before the rail. Hidden until it has focus. A press moves focus to the page,
 * so a keyboard need not pass the whole rail. Its link works without a script too.
 */
export function SkipLink({ to, onSkip }: { to: string; onSkip: () => void }) {
  return (
    <a
      href={`#${encodeURIComponent(to)}`}
      data-skip-link=""
      onClick={(e) => {
        e.preventDefault();
        onSkip();
      }}
      className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[60] focus:rounded-sm focus:border focus:border-border-2 focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:text-text focus:shadow-lifted"
    >
      Skip to the page
    </a>
  );
}

/** Row S26, Nate's pick on Dec 5: "A phone's width, 412, while it holds a place." The side column's floor then. */
export const SIDE_FLOOR = 412;

/** Row S19's two clocks. A pointer resting on the button this long shows the rail, so a hand passing by does not. */
export const RAIL_SHOWS_MS = 100;
/** A pointer gone from the rail this long hides it, counted from the moment it left. Back in time, it stays. */
export const RAIL_HIDES_MS = 250;

/**
 * The frame's own width, watched, so the columns never squeeze the stage under its floor. And a tucked pane's strip,
 * which is as wide as the largest space, read from the page so a spacing setting is followed.
 */
function useFrame(ref: RefObject<HTMLDivElement | null>) {
  const [box, setBox] = useState(() => ({ width: typeof window === "undefined" ? 0 : window.innerWidth, tucked: 0 }));
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => {
      const width = el.clientWidth;
      const tucked = Number.parseFloat(getComputedStyle(el).getPropertyValue("--wx-space-7")) || 0;
      setBox((b) => (b.width === width && b.tucked === tucked ? b : { width, tucked }));
    };
    // An observer reports once as soon as it starts, so this also reads the first size.
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return box;
}

/**
 * The shell frame: six regions, five layouts, and the phone reflow. Row S14.
 * The page never scrolls. Only the Brief's stage does, row S12. Every other layout fits its stage.
 * Row S16: the rail and the pane resize by dragging their edges, and the stage is a container, so what is on it
 * reflows by the stage's own width, not the window's.
 */
/**
 * The page's box around the shell: the full height of the window, never scrolling, in the look's page colors. Lines'
 * door missing list, item 5, Dec 8. With @wxbase/shell/page.css, it is all an app sets around the shell. Anything the
 * app puts above the shell, like the lab's bar, goes inside it, before the shell.
 */
export function ShellPage({ children }: { children: ReactNode }) {
  return (
    <div data-wx-page="" className="flex h-dvh flex-col overflow-hidden bg-bg text-text">
      {children}
    </div>
  );
}

export function Shell({ layout, rail, top, glance, stage, dock, pane, tabs, onPane, waiting = 0, strip: way, filter, floats, widths, onWidths, paneOpen = false, railOpen = true, onRail, needs = 0, steps, trade, sideFloats, chatAt = null, phoneChat = null, noChat = false, hasFlow, hasOne, micKey = "none", heading, headed = false, titled = false}: ShellProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const frame = useFrame(frameRef);
  // A phone's frame, Nate's Dec 7 handoff: a top row, the strip, the page, and a bottom row. The rail opens from the
  // bottom row's left button, as tall as what is in it. One panel at a time: opening the rail closes the work.
  const phone = usePhone();
  const aPhone = useOnPhone();
  const chatScreen = phone ? phoneChat : null;
  // Step 1.62: the skip link's target, and the page's heading.
  const pageId = useId();
  const mainRef = useRef<HTMLElement>(null);
  const h1 = shellHeading({ heading, headed, chatScreen: chatScreen != null });
  // Its title, drawn, where nothing else on a phone names the place. It comes under the glance, over what it names.
  const drawnTitle = phone && titled && !headed && !chatScreen;
  // Step 2.60, row S4: a Flow on a phone has none. Nate's pick on glance-phone, Dec 30: "No glance there".
  const glanceHere = phone && layout !== "flow";
  const pageHeading = h1 ? (
    <h1 data-page-heading="" data-page-title={drawnTitle ? "" : undefined} className={drawnTitle ? "m-0 mb-2 font-display text-xl font-label wrap-anywhere" : "sr-only"}>
      {h1}
    </h1>
  ) : null;
  const [drawer, setDrawer] = useState(false);
  const drawn = phone && drawer;
  const [strip, setStrip] = useState<HTMLElement | null>(null);
  const [corner, setCorner] = useState<HTMLElement | null>(null);
  const [bottomEl, setBottomEl] = useState<HTMLElement | null>(null);
  const bottomH = useHeight(phone ? bottomEl : null);
  const openDrawer = (open: boolean) => {
    setDrawer(open);
    if (open && paneOpen) onPane?.(false);
    if (open) askSheet.hide();
  };
  // Step 1.29: one panel at a time. The ask sheet, opened, closes the rail and The work.
  const latestPane = useRef({ paneOpen, onPane });
  useEffect(() => {
    latestPane.current = { paneOpen, onPane };
  });
  useEffect(
    () =>
      askSheet.watch(() => {
        if (!askSheet.get()) return;
        setDrawer(false);
        const p = latestPane.current;
        if (p.paneOpen) p.onPane?.(false);
      }),
    [],
  );
  // Step 1.26: hold a corner to peek at its panel, slide to a row, and let go to go there. A tap is unchanged.
  useHoldToPeek(phone, {
    rail: { open: () => openDrawer(true), close: () => setDrawer(false) },
    work: {
      open: () => {
        setDrawer(false);
        askSheet.hide();
        onPane?.(true);
      },
      close: () => onPane?.(false),
    },
  });
  // Settings lives in the rail. Opened from elsewhere, like Find anything, the rail shows for it: a phone's opens, and a
  // desktop's hidden rail comes back. On a phone it starts on its list each time it opens.
  const view = useRailView();
  useEffect(() =>
    onShowRail(() => {
      if (phone) openDrawer(true);
      else if (onRail && !railOpen) onRail(true);
    }),
  );
  useEffect(() => onLeaveRail(() => setDrawer(false)), []);
  useEffect(() => {
    if (phone && !drawn) railView.set("rail");
  }, [phone, drawn]);
  // Step 1.24: the filter icon's menu. It closes on Done, on a press behind it, on Esc, and when the place changes: it
  // keeps the layout it was opened on, and shows only there.
  const [menuAt, setMenuAt] = useState<LayoutId | null>(null);
  const menu = menuAt === layout;
  const setMenu = (open: boolean) => setMenuAt(open ? layout : null);
  const menuOn = menu && !!filter && (filter.strip || !!filter.body);
  useEffect(() => {
    if (!menuOn) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      setMenuAt(null);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [menuOn]);
  // Esc closes the rail first, before a float hears it.
  useEffect(() => {
    if (!drawn) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      setDrawer(false);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [drawn]);
  const now: Columns = widths ?? frameWidths;
  const traded = !!trade?.traded;
  const sideOpen = traded && !!trade?.sideOpen;
  // The side column: the pane, or, traded, the place. Open, it has an edge. Traded, its floor is a phone's width.
  const sideShown = paneOpen && (!traded || sideOpen);
  const limits = columnLimits(frameWidths, frame.width, now, sideShown, frame.tucked, sideOpen ? SIDE_FLOOR : 0);
  const w = fitColumns(now, limits);
  const style = onWidths ? ({ "--wx-rail-width": `${w.rail}px`, "--wx-pane-width": `${w.pane}px` } as CSSProperties) : undefined;

  // Row S19, Nate, Dec 4: "Default open; a button hides it; hover opens for a preview, non-hover hides it; click on
  // hover keeps it open." And: "When open, I want the button on the rail and then it doesn't change position when hidden."
  // Hidden, hovering the button or the rail shows it over the stage, which never moves. It goes a moment after the
  // pointer leaves, counted from the moment it left. A click on the button, or anywhere in the preview, keeps it open.
  // A press anywhere else closes it at once. Focus shows it too.
  const hidden = !!onRail && !railOpen;
  const [peek, setPeek] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  // Whether the pointer is over the rail or its button. Crossing in or out is what starts a clock. Moving about on
  // either side of the line starts nothing, so the speed of the hand never changes when the rail opens or closes.
  const inside = useRef(false);
  const onRailOrButton = (t: EventTarget | null) => t instanceof Element && !!t.closest('[data-region="rail"], [data-rail-toggle]');
  const stop = () => window.clearTimeout(timer.current);
  const after = (ms: number, show: boolean) => {
    stop();
    timer.current = window.setTimeout(() => setPeek(show), ms);
  };
  const setRail = (open: boolean) => {
    stop();
    setPeek(false);
    // Hidden by the button, the pointer is on the button. It must leave and come back before the rail shows again.
    inside.current = !open;
    onRail?.(open);
  };
  const enter = () => {
    if (inside.current) return;
    inside.current = true;
    stop();
    if (!peek) after(RAIL_SHOWS_MS, true);
  };
  const exit = () => {
    if (!inside.current) return;
    inside.current = false;
    stop();
    if (peek) after(RAIL_HIDES_MS, false);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!hidden || e.pointerType === "touch") return;
    if (onRailOrButton(e.target)) enter();
    else exit();
  };
  const leave = () => {
    if (hidden) exit();
  };
  // A press anywhere else, like the pane, closes the preview at once.
  const downCapture = (e: PointerEvent<HTMLDivElement>) => {
    if (!hidden || !peek || onRailOrButton(e.target)) return;
    stop();
    inside.current = false;
    setPeek(false);
  };
  const focusIn = (e: FocusEvent<HTMLDivElement>) => {
    if (hidden && onRailOrButton(e.target)) after(0, true);
  };
  const focusOut = (e: FocusEvent<HTMLDivElement>) => {
    if (hidden && !onRailOrButton(e.relatedTarget) && !inside.current) after(0, false);
  };
  const clickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (hidden && peek && e.target instanceof Element && e.target.closest('[data-region="rail"]')) setRail(true);
  };
  // On a phone, a row in the rail goes to its place and closes the rail. Step 2.14: once the row has heard the press. It closed first,
  // and Settings went with it, so a row in Settings never heard one.
  const clicked = (e: MouseEvent<HTMLDivElement>) => {
    if (drawn && e.target instanceof Element && e.target.closest('[data-region="rail"] [data-rail-go]')) setDrawer(false);
  };
  // One button, the height of the top bar's words, so the top bar never changes height when it moves in.
  const toggle = onRail ? (
    <button
      type="button"
      data-rail-toggle=""
      onClick={() => setRail(!railOpen)}
      aria-label={railOpen ? "Hide the rail" : `Show the rail${needs ? `. ${needs} ${needs === 1 ? needsWords.one : needsWords.other}` : ""}`}
      className="wx-btn relative z-50 flex h-[calc(var(--wx-text-sm)*var(--wx-leading))] shrink-0 items-center gap-2 rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-2 text-sm hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)] max-desk:hidden"
    >
      <span aria-hidden="true">◧</span>
      <span aria-hidden="true">{railOpen ? "Hide the rail" : "Show the rail"}</span>
      {!railOpen && needs ? <Count n={needs} says={needsWords} /> : null}
    </button>
  ) : null;

  // Row S20: Back and Forward, beside the rail's button, so they stay in view with the rail open or hidden.
  const stepClass =
    "wx-btn grid h-[calc(var(--wx-text-sm)*var(--wx-leading))] min-w-[calc(var(--wx-text-sm)*var(--wx-leading))] shrink-0 place-items-center rounded-sm px-1 text-sm hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)] disabled:opacity-40 disabled:hover:bg-transparent";
  const stepper = steps ? (
    <span data-place-steps="" className="relative z-50 flex gap-px max-desk:hidden">
      <button type="button" data-place-back="" aria-label="Back" title="Back" disabled={!steps.canBack} onClick={steps.onBack} className={stepClass}>
        <span aria-hidden="true">←</span>
      </button>
      <button type="button" data-place-forward="" aria-label="Forward" title="Forward" disabled={!steps.canForward} onClick={steps.onForward} className={stepClass}>
        <span aria-hidden="true">→</span>
      </button>
    </span>
  ) : null;
  // A phone's Back: one chevron at the left of the top bar, while there is somewhere to go back to.
  const phoneBack =
    steps && steps.canBack ? (
      <button type="button" data-phone-back="" aria-label="Back" onClick={steps.onBack} className="wx-btn -ml-2 grid size-[var(--wx-press-area)] shrink-0 place-items-center rounded-sm text-md desk:hidden">
        <span aria-hidden="true">‹</span>
      </button>
    ) : null;

  // A phone's two corners. Nate's pick, Dec 7: "Bottom corners". The rail's button at the left and The work at the right,
  // with the ask box between them, in thumb reach.
  // As tall as the handoff's sketch, 40 px at comfortable spacing, for a thumb.
  // Step 1.26: a hold on a corner peeks. shell.css keeps the browser's own touch moves off the corners.
  const cornerClass = "wx-btn flex h-[calc(var(--wx-space-6)+var(--wx-space-2))] shrink-0 items-center gap-1 rounded-sm border border-border-2 bg-surface px-2 text-sm";
  const railCorner = (
    // Its words say what a press does, as the rail's button on a desktop does. Row S5: it is not a fold, so no expanded.
    // Nate, Dec 8: "Work button gets the word "Work", the rail button gets the icon for rail." So it is square, with the
    // rail's mark alone. Its label still says what a press does.
    <button type="button" data-phone-rail="" data-open={drawer ? "" : undefined} aria-label={drawer ? "Hide the rail" : "Show the rail"} onClick={() => openDrawer(!drawer)} className={cx(cornerClass, "aspect-square justify-center px-0 text-xl leading-none", drawer && "border-text")}>
      <span aria-hidden="true">◧</span>
    </button>
  );
  const workCorner = (
    <button
      type="button"
      data-phone-work=""
      data-open={paneOpen ? "" : undefined}
      aria-label={`${paneOpen ? "Close Work" : "Open Work"}${waiting ? `. ${waiting} ${waiting === 1 ? yours.one : yours.other}` : ""}`}
      onClick={() => {
        setDrawer(false);
        askSheet.hide();
        onPane?.(!paneOpen);
      }}
      className={cx(cornerClass, paneOpen && "border-text")}
    >
      <span aria-hidden="true">Work</span>
      {waiting ? <Count n={waiting} says={yours} /> : null}
    </button>
  );

  const set = (side: keyof Columns, n: number, done: boolean) => onWidths?.(fitColumns({ ...w, [side]: n }, limits), done);
  const edge = (side: keyof Columns) => (
    <Edge
      kind={side}
      label={side === "rail" ? "The rail's width" : "The pane's width"}
      axis="x"
      sign={side === "rail" ? 1 : -1}
      grip
      value={w[side]}
      min={limits[side].min}
      max={limits[side].max}
      from={() => w[side]}
      onDrag={(n) => set(side, n, false)}
      onDrop={(n) => set(side, n, true)}
      onStep={(dir) => set(side, w[side] + dir * Math.round(frameWidths.rail * 0.08), true)}
      onEnd={(end) => set(side, limits[side][end], true)}
      onReset={() => onWidths?.(null, true)}
      className="max-desk:hidden"
    />
  );

  // Step 2.31, row S14: a phone's record scrolls as one page, by his pick on phone-report. A desktop's does not. Step 2.60: nor did a phone's
  // on its side, and there the record's own part had no height left at all.
  const pageScrolls = !chatAt && (layout === "brief" || (layout === "record" && (phone || aPhone)));

  return (
    <StripSlot value={phone ? strip : null}>
    <StageScrolls value={pageScrolls}>
    <StripWays value={{ way: way?.way ?? "strip", onWay: way?.onWay }}>
    <FilterDoor value={!phone && filter?.body ? { on: filter.on, opened: menuOn, open: () => setMenuAt(layout), close: () => setMenuAt(null), strip: filter.strip, body: filter.body } : null}>
    <div
      ref={frameRef}
      data-wx-shell=""
      data-layout={layout}
      data-rail={onRail ? (railOpen ? "open" : "hidden") : undefined}
      data-peek={hidden && peek ? "" : undefined}
      data-traded={traded ? "" : undefined}
      data-side={traded ? (sideOpen ? "open" : "tucked") : undefined}
      data-drawer={drawn ? "rail" : undefined}
      onPointerMove={move}
      onPointerLeave={leave}
      onPointerDownCapture={downCapture}
      onFocusCapture={focusIn}
      onBlurCapture={focusOut}
      onClickCapture={clickCapture}
      onClick={clicked}
      style={phone ? ({ ...style, "--wx-bottom-h": `${bottomH}px` } as CSSProperties) : style}
      className="wx-shell relative grid min-h-0 flex-1 grid-cols-[var(--wx-rail-width)_minmax(0,1fr)_auto] overflow-hidden bg-bg text-text max-desk:grid-cols-[minmax(0,1fr)] max-desk:grid-rows-[auto_auto_minmax(0,1fr)_auto]"
    >
      <SkipLink to={pageId} onSkip={() => mainRef.current?.focus()} />
      {/* On a phone, the page behind the open rail. A press on it closes the rail. The bottom row stays in reach. */}
      {drawn ? <div data-rail-scrim="" aria-hidden="true" onClick={() => setDrawer(false)} className="absolute inset-x-0 top-0 bottom-[var(--wx-bottom-h)] z-30 bg-text/20" /> : null}
      <nav
        aria-label="Workspace"
        data-region="rail"
        className={cx(
          "flex min-h-0 flex-col gap-px overflow-y-auto border-r border-rail-border bg-rail-bg px-2 py-3 text-rail-text desk:col-start-1",
          // Step 2.54: in Settings a pick can make its words shorter. The scrollbar keeps its room, or it goes and every choice jumps.
          "has-[[data-setting]]:[scrollbar-gutter:stable]",
          // Nate on Dec 7: "The rail has tons of empty space in the upper half, clean that up." On a phone it is as tall
          // as what is in it, and no taller, and it rises from just above its button.
          drawn ? "absolute bottom-[var(--wx-bottom-h)] left-0 z-40 max-h-[calc(100%-var(--wx-bottom-h))] w-[84%] rounded-tr-lg border-t shadow-lifted" : "max-desk:hidden",
          // For Settings it grows to its full height, planning's lean, asked as settings-place.
          drawn && view === "settings" && "top-0",
        )}
      >
        {drawn ? (
          <div className="mb-1 flex justify-end">
            <button type="button" data-rail-hide="" onClick={() => setDrawer(false)} className="wx-btn rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-2 py-1 text-sm">
              Hide the rail
            </button>
          </div>
        ) : null}
        {/* The button's place on the rail: the same left and top as the top bar's words. Hidden, the place stays empty
            under the button, which waits in the top bar at the same spot. */}
        {onRail ? (
          <div data-rail-toggle-row="" className="-mt-[calc(var(--wx-space-3)-var(--wx-space-2))] mb-2 flex items-center gap-1 px-2">
            {railOpen ? toggle : <span aria-hidden="true" className="h-[calc(var(--wx-text-sm)*var(--wx-leading))]" />}
            {railOpen ? stepper : null}
          </div>
        ) : stepper ? (
          <div data-rail-toggle-row="" className="mb-2 flex px-2">
            {stepper}
          </div>
        ) : null}
        {rail}
      </nav>
      {/* On a phone this column dissolves into the shell's own rows, so the pane can cover the top, the glance, and the stage, and leave the dock in reach. */}
      {/* Row S26: traded, this column dissolves too, so the work can take the stage's row and the stage the side column. */}
      <div data-main="" className={pane ? "grid min-h-0 min-w-0 grid-rows-[auto_auto_minmax(0,1fr)_auto_auto] max-desk:contents desk:col-start-2 desk:border-r desk:border-border" : "grid min-h-0 min-w-0 grid-rows-[auto_auto_minmax(0,1fr)_auto_auto] max-desk:contents desk:col-start-2"}>
        <header data-region="top" className="flex min-w-0 items-center gap-3 border-b border-border px-4 py-2 max-desk:col-start-1 max-desk:row-start-1 max-desk:gap-1 max-desk:py-0 max-desk:pr-2 max-desk:pl-1">
          {phoneBack}
          {hidden ? toggle : null}
          {hidden ? stepper : null}
          {/* A phone's top row: Needs you, the places, and the pins, scrolling sideways. Find stays at the right. */}
          {phone ? (
            // Its height is set to the tabs', since a row that scrolls sideways is laid out with room for a scrollbar it
            // never draws.
            <nav ref={moreRef} aria-label="Places and pins" data-region="tabs" data-scrolls-x="" className="flex h-[calc(var(--wx-space-6)+var(--wx-space-2))] min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
              {tabs}
            </nav>
          ) : null}
          {/* The filter icon, before Find, on a place with a strip or filters. On, it is filled, in ink: not blue, row
              L7, and not a count, row L4. */}
          {phone && filter && (filter.strip || filter.body) ? (
            <button
              type="button"
              data-filter-open=""
              data-on={filter.on ? "" : undefined}
              aria-haspopup="dialog"
              aria-label={`Filter and sort${filter.on ? ". A filter is on." : ""}`}
              onClick={() => setMenu(!menu)}
              className={cx("wx-btn grid size-6 shrink-0 place-items-center rounded-sm", filter.on ? "bg-text text-bg" : "text-text hover:bg-bg-2")}
            >
              {filterIcon}
            </button>
          ) : null}
          {top}
        </header>
        {phone ? (
          // The strip: the place's own index, under the top row. It stays put, and is gone where a place has none.
          <div ref={setStrip} data-region="strip" className={cx("@container min-w-0 empty:hidden max-desk:col-start-1 max-desk:row-start-2", chatScreen ? "hidden" : null)} />
        ) : (
          <div data-region="glance" className={cx("relative min-w-0 border-b border-border max-desk:col-start-1 max-desk:row-start-2", ROUND_THE_CORNER)}>
            {glance}
            {/* Traded, the strip is over the work and not over the place. */}
            {layout === "flow" && !traded ? <div ref={setCorner} data-glance-corner="" className="absolute top-1 right-4 empty:hidden" /> : null}
          </div>
        )}
        {/* Row S16: the stage is a container. On it, @wide: and @max-wide: follow the stage's width. */}
        <div data-stage-frame="" className="@container relative min-h-0 max-desk:col-start-1 max-desk:row-start-3">
          {chatScreen ? (
            <main ref={mainRef} id={pageId} tabIndex={-1} data-region="stage" data-chat-at="screen" className="grid h-full min-h-0 overflow-hidden p-3 outline-none">
              {pageHeading}
              {chatScreen}
            </main>
          ) : (
          <main
            ref={mainRef}
            id={pageId}
            tabIndex={-1}
            data-region="stage"
            data-scrolls={pageScrolls ? "" : undefined}
            data-chat-at={chatAt ?? undefined}
            className={cx(pageScrolls ? "h-full min-h-0 overflow-y-auto overscroll-contain p-4 max-desk:p-3" : cx("h-full min-h-0 overflow-hidden p-4 max-desk:p-3", phone && (glanceHere && drawnTitle ? "grid grid-rows-[auto_auto_minmax(0,1fr)]" : glanceHere || drawnTitle ? "grid grid-rows-[auto_minmax(0,1fr)]" : "grid grid-rows-[minmax(0,1fr)]")), "outline-none")}
          >
            {drawnTitle ? null : pageHeading}
            {/* On a phone the glance is the page's first line, and scrolls away with it. It still folds and opens, row S4. */}
            {glanceHere ? (
              <div data-region="glance" className="-mx-3 -mt-3 mb-1 min-w-0">
                {glance}
              </div>
            ) : null}
            {drawnTitle ? pageHeading : null}
            <GlanceCorner value={corner}>{stage}</GlanceCorner>
          </main>
          )}
          {floats && !traded ? (
            <div data-floats="" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
              {floats}
            </div>
          ) : null}
          {/* Step 1.24: the filter icon's menu, from the bottom, on a phone. The page stays in view above it and changes as
              you pick. A desktop's opens under its door, step 1.27. */}
          {menuOn && filter && phone ? (
            <>
              <div data-filter-scrim="" aria-hidden="true" onClick={() => setMenu(false)} className="absolute inset-0 z-40 bg-text/10" />
              <FilterMenu strip={filter.strip} body={filter.body} onDone={() => setMenu(false)} className="absolute inset-x-0 bottom-0 z-50 max-h-[80%] rounded-t-lg border-t" />
            </>
          ) : null}
          {/* Row S26, Nate's pick: "As the sketch did." Traded, a row in this narrow column opens a sheet inside it. */}
          {traded && sideFloats ? (
            <div data-side-floats="" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
              {sideFloats}
            </div>
          ) : null}
        </div>
        <footer ref={setBottomEl} data-region="dock" className="border-t border-border bg-bg px-4 pt-2 max-desk:col-start-1 max-desk:row-start-4 max-desk:z-50 max-desk:flex max-desk:items-end max-desk:gap-2 max-desk:px-3 max-desk:pb-2">
          {chatScreen ? (
            <div className="min-w-0 flex-1">{dock}</div>
          ) : phone ? (
            <>
              {railCorner}
              <div className="min-w-0 flex-1">{dock}</div>
              {workCorner}
            </>
          ) : (
            dock
          )}
        </footer>
      </div>
      {pane}
      {trade && traded ? (
        <>
          {/* A float opens over the wide column, where the work is. */}
          {floats ? (
            <div data-floats-cell="" className="pointer-events-none relative z-30 max-desk:hidden">
              <div data-floats="" className="pointer-events-none absolute inset-0 overflow-hidden">
                {floats}
              </div>
            </div>
          ) : null}
          {sideOpen ? (
            <div data-side-head="" className="flex min-w-0 items-center gap-2 border-b border-border px-3 py-2 max-desk:hidden">
              <h2 className="m-0 min-w-0 flex-1 truncate text-sm font-label text-text-2">{trade.place}</h2>
              {/* Nate on Dec 5: "On swap - the side panel still has that button for swapping." */}
              <SwapButton at="side" onSwap={trade.onTrade} />
              <button type="button" onClick={() => trade.onSide(false)} aria-label="Tuck the place away" className="wx-btn grid size-6 shrink-0 place-items-center rounded-sm text-text-2 hover:text-text">
                ›
              </button>
            </div>
          ) : (
            // Nate's pick, Dec 5: "The place's name, like Brief." Traded and tucked, the strip names the place.
            <button
              type="button"
              data-side-strip=""
              onClick={() => trade.onSide(true)}
              aria-label={`Open the place at the side. ${trade.place}.`}
              className="wx-btn grid h-full w-full content-start justify-items-center gap-3 py-3 text-text-2 hover:bg-bg-2 hover:text-text max-desk:hidden"
            >
              <span aria-hidden="true">‹</span>
              <span aria-hidden="true" className="wx-upright text-sm font-label">
                {trade.place}
              </span>
            </button>
          )}
        </>
      ) : null}
      {onWidths ? (
        <>
          {hidden ? null : edge("rail")}
          {sideShown ? edge("pane") : null}
        </>
      ) : null}
      <KeysPage noChat={noChat} mic={micKey} flow={hasFlow} one={hasOne} />
    </div>
    </FilterDoor>
    </StripWays>
    </StageScrolls>
    </StripSlot>
  );
}
