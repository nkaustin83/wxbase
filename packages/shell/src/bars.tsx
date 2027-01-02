import type { Glance, Ref } from "@wxbase/contracts";
import { Button, Count, cx, Fold, Tip } from "@wxbase/ui";
import { Fragment, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useHeldRoom } from "./held-room";
import { Mention } from "./mention";
import { needsWords } from "./needs";
import { NoteMark } from "./notes";
import { opensRef } from "./opens";
import { UNPIN } from "./rail";
import { Whole } from "./sentences";
import type { HeldRooms } from "./settings";

/** The top bar: where you are, then the bar's actions. */
export function TopBar({ crumb, children }: { crumb: readonly string[]; children?: ReactNode }) {
  return (
    <>
      {/* Nate on Dec 7: "Breadcrumb does not bring enough utility value to justify its mobile viewport real estate." A
          phone has none. A desktop keeps its own, and a record still says where it lives, in its own header. */}
      <p className="m-0 min-w-0 flex-1 truncate font-num text-sm text-text-2 max-desk:hidden">{crumb.join(" / ")}</p>
      {children}
    </>
  );
}

const glanceValue = new Intl.NumberFormat("en");
const valueOf = (f: Glance) => (typeof f.value === "number" ? glanceValue.format(f.value) : f.value);
const sayOf = (f: Glance) => `${f.label}, ${valueOf(f)}, ${f.reading}. Opens ${f.opens.label}.`;

/** A word that keeps its capital inside a sentence. */
const KEEPS_ITS_CAPITAL = /^(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|January|February|March|April|May|June|July|August|September|October|November|December|I)\b/;
/**
 * A figure's name inside the folded sentence. Only its first letter goes small, and not that of a day, a month, or letters
 * like PRs. Step 2.15: every letter did, so "Monday's brief" was drawn as "monday's brief".
 */
export const nameInSentence = (label: string): string => (KEEPS_ITS_CAPITAL.test(label) || /^\S\S*\p{Lu}/u.test(label) ? label : label.slice(0, 1).toLowerCase() + label.slice(1));

/**
 * A value in words, as its statements: "3 filed, 2 asked" is two. Row F8, Nate on Dec 22: "each statement needs it's own
 * line, multiple can be on the same line." and "Fragments are visually unacceptable." A statement ends at a comma, a
 * semicolon or a full stop with a space after it, so "1,200 filed" is one. A no-break space there ends nothing: the app
 * that wrote it says the two hold together, as in "Dec 22,\u00a08:00 AM".
 */
export const statementsOf = (words: string): string[] => words.trim().replace(/([,;.])(?:(?![\u00a0\u2007\u202f\ufeff])\s)+/g, "$1\n").split("\n");
/** The letters a figure's one column always has room for, like "At least 4". A value of more takes a wider place. */
const ONE_COLUMN = 10;
/**
 * The open glance's columns. Step 1.99: the least width is ONE_COLUMN letters of a figure's size, each 0.6 of it in the
 * numbers' font, and the figure's own padding. It came from the spacing alone, so under compact a value ran over the next.
 */
const FIGURE_COLUMNS = "grid-cols-[repeat(auto-fill,minmax(calc(var(--wx-text-xl)*6+var(--wx-space-3)*2),1fr))]";

/**
 * Words drawn as their statements. The space between two is outside both, so a line ends there first. A statement breaks
 * inside only when it is wider than all the room there is, since nothing is ever cut and nothing runs over its neighbor.
 */
const Statements = ({ words }: { words: string }) =>
  statementsOf(words).map((s, i) => (
    <Fragment key={i}>
      {i ? " " : null}
      <span data-statement="" className="inline-block max-w-full text-balance wrap-anywhere">
        {s}
      </span>
    </Fragment>
  ));

/**
 * A figure at its full size, in the open glance. Its words are never cut, on a phone too. Row F8: its reading.
 * Step 1.98: a number stays whole. A value in words starts a new line only between its statements. When one column is too
 * narrow for it, it takes two, and on a phone the row. The label and the reading wrap in lines of about one length, so no
 * word is left alone on the last. Step 1.99: the reading's statements stay whole too, where they fit.
 */
function Figure({ figure, onOpen }: { figure: Glance; onOpen: (r: Ref, from?: DOMRect) => void }) {
  const words = typeof figure.value === "string" ? figure.value : null;
  return (
    // Row S28: a figure whose list has a note wears the folded corner.
    <div className={cx("relative grid", words && words.length > ONE_COLUMN && "col-span-2 max-desk:col-span-full")}>
    <button
      type="button"
      data-figure=""
      ref={opensRef(figure.opens)}
      onClick={(e) => onOpen(figure.opens, e.currentTarget.getBoundingClientRect())}
      aria-label={sayOf(figure)}
      className="wx-btn grid min-w-0 content-start justify-items-start gap-px rounded-sm px-3 py-2 text-left hover:bg-bg-2"
    >
      <span className="text-xs text-balance text-text-2 wrap-anywhere">{figure.label}</span>
      <b className={cx("font-num text-xl font-normal tabular-nums", !words && "whitespace-nowrap")}>
        {words ? <Statements words={words} /> : valueOf(figure)}
      </b>
      <span data-reading="" className="text-xs text-balance text-text-2 wrap-anywhere">
        <Statements words={figure.reading} />
      </span>
    </button>
    <NoteMark of={figure.opens} />
    </div>
  );
}

type GlanceParts = { figures: readonly Glance[]; reading: boolean; again: (() => void) | undefined; rooms: HeldRooms | undefined; onOpen: (r: Ref, from?: DOMRect) => void };

/** Step 2.13: figures that could not be read left an empty line for good. Now it says so, and a press reads them again. */
const NotCounted = ({ again }: { again: () => void }) => (
  <span data-glance-not-read="">
    <Whole>The figures could not be read.</Whole>{" "}
    <button type="button" onClick={again} className="wx-btn relative underline max-desk:before:absolute max-desk:before:inset-x-0 max-desk:before:top-1/2 max-desk:before:h-[var(--wx-press-area)] max-desk:before:-translate-y-1/2 max-desk:before:content-['']">
      Try again
    </button>
  </span>
);

/**
 * The folded glance's sentence.
 * Step 1.30, Nate's note on fixes-rows: "each number and Open the glance have a press area at least 32 px tall, and no
 * press area covers another control. Add the few px of height that takes." On a phone each line of the sentence is as
 * tall as a number's press area, so an area stays inside its own line. The tall line holds the room the padding above it
 * gave, so the padding goes, and the glance grows only by what the areas need.
 */
function FoldedGlance({ figures, reading, again, rooms }: Omit<GlanceParts, "onOpen">) {
  const box = useRef<HTMLParagraphElement>(null);
  useHeldRoom(box, "folded", reading, rooms);
  return (
    <p ref={box} data-glance-folded="" className="m-0 px-4 pt-2 text-sm wrap-anywhere max-desk:px-3 max-desk:leading-[var(--wx-press-area)] max-desk:pt-0">
      {reading && again ? <NotCounted again={again} /> : reading ? "\u00a0" : null}
      {figures.map((f, i) => (
        <span key={f.label}>
          <Mention to={f.opens} mark={i < figures.length - 1 ? "," : "."} data-figure="" aria-label={sayOf(f)} className="relative max-desk:before:absolute max-desk:before:inset-x-0 max-desk:before:top-1/2 max-desk:before:h-[var(--wx-press-area)] max-desk:before:-translate-y-1/2 max-desk:before:content-['']">
            {/* Step 2.33: the number font spaces words too wide, so a figure with words in it, like 3 of 6, takes the words' own. */}
            <b className={cx("font-normal tabular-nums", !/\p{L}/u.test(valueOf(f)) && "font-num")}>{valueOf(f)}</b> {nameInSentence(f.label)}
          </Mention>
          {i < figures.length - 1 ? " " : null}
        </span>
      ))}
    </p>
  );
}

/** The open glance's figures. */
function OpenGlance({ figures, reading, again, rooms, onOpen }: GlanceParts) {
  const box = useRef<HTMLDivElement>(null);
  useHeldRoom(box, "open", reading, rooms);
  return (
    <div ref={box} data-glance-open="" className={cx("grid content-start gap-px pb-1", FIGURE_COLUMNS)}>
      {reading && again ? (
        <p className="col-span-full m-0 px-3 py-2 text-sm">
          <NotCounted again={again} />
        </p>
      ) : reading ? (
        // One figure's room, with the sizes a figure has.
        <div aria-hidden="true" className="grid gap-px px-3 py-2">
          <span className="text-xs">{"\u00a0"}</span>
          <b className="font-num text-xl font-normal">{"\u00a0"}</b>
          <span className="text-xs">{"\u00a0"}</span>
        </div>
      ) : null}
      {figures.map((f) => (
        <Figure key={f.label} figure={f} onOpen={onOpen} />
      ))}
    </div>
  );
}

/**
 * The glance strip. Row S4, Nate's pick on Dec 5: "Sentence." Folded, it is one sentence of the figures, and each
 * number, with its name, opens what it counts, row S5. Row F8, his words: "Folded, each number shows with its name, and
 * its reading shows when the glance is open." Open, each figure shows once, whole, with its reading. Open or folded is
 * kept for each person when the app passes it in. Its words wrap and are never cut, on a phone too.
 * Row S21, Nate on Dec 5: "The numbers in the glance's sentence are mentions too. Same mark." So a click on
 * one opens what it counts as a float.
 */
export function GlanceStrip({
  figures,
  reading = false,
  again,
  rooms,
  onOpen,
  open,
  onFold,
}: {
  figures: readonly Glance[];
  /** Step 1.101, row S14: the figures are still being read. The folded sentence holds its line, and the open glance a row, so the page does not drop when they come. */
  reading?: boolean;
  /** Step 2.13: given while the figures could not be read. It reads them again. */
  again?: (() => void) | undefined;
  /** Step 2.15, row S14: the room each form took last time, by its width, held while the figures are read. Without it, one line and one row. */
  rooms?: HeldRooms;
  onOpen: (r: Ref, from?: DOMRect) => void;
  /** Whether the glance is open. The app keeps it for each person. */
  open?: boolean;
  onFold?: (open: boolean) => void;
}) {
  const [own, setOwn] = useState(false);
  const shown = open ?? own;
  const change = (next: boolean) => {
    setOwn(next);
    onFold?.(next);
  };
  return (
    <div className="grid gap-1" data-glance-state={shown ? "open" : "folded"}>
      {shown ? null : <FoldedGlance figures={figures} reading={reading} again={again} rooms={rooms} />}
      {/* And Open the glance is as tall as a press area on a phone, under the sentence, not under its numbers. Its own
          height holds the room its padding gave. */}
      <div className="px-4 py-1 max-desk:px-3 max-desk:py-0 max-desk:[&_[data-wx-fold]>button]:min-h-[var(--wx-press-area)]">
        <Fold label="Open the glance" openLabel="Fold the glance" open={shown} onOpenChange={change}>
          <OpenGlance figures={figures} reading={reading} again={again} rooms={rooms} onOpen={onOpen} />
        </Fold>
      </div>
    </div>
  );
}

const yours = { one: "waits for your yes", other: "wait for your yes" };

export type SidePaneProps = {
  title: string;
  open: boolean;
  onOpen: () => void;
  /** Tucks it on a desktop. Closes it on a phone. */
  onClose: () => void;
  /** Where the work is, in a few words, like Waits for a yes. */
  status: string;
  /** How many things in it wait for a person's yes. Row S15: a tucked strip shows the count. */
  waiting?: number;
  /**
   * Row S26: the work's Swap. At the side it moves the work to the workspace. Traded, the work is in the middle, and it
   * moves the work back to the side panel. On a Canvas the work waits at the side by itself, and `held` takes Swap away
   * there. A phone has none.
   */
  trade?: { traded: boolean; onTrade: () => void; held?: boolean };
  /**
   * Row W2, Nate's answer on Dec 5: "Two tabs at the top of the side pane: Work and Kept". Given, the pane has both, and
   * Work keeps its three lists. Tucked, the strip says which tab is open, row S15.
   */
  kept?: ReactNode;
  /**
   * Which tab is open, when the page keeps it. Row S15, Nate's note on kept-title, Dec 6: "when I ask for something, the
   * pane opens on Work", so the page sets it to work on an ask. Without it, the pane keeps its own.
   */
  tab?: PaneTab;
  onTab?: (tab: PaneTab) => void;
  children: ReactNode;
};
export type PaneTab = "work" | "kept";

// Row S26, Nate on Dec 5: "The Swap button should just be the icon + "Swap" with a hover tooltip that says "Swap to to
// the workspace."" And: "The stage button Needs to be just the Icon with the word "Swap" with tooltip on hover that
// says "Move to side panel"". The doubled "to" is dropped.
export const SWAP_TO_WORKSPACE = "Swap to the workspace.";
export const SWAP_TO_SIDE = "Move to side panel";

/**
 * Swap: an icon and the word, with a tip that says where what is in its column goes. One in the side column, and one
 * in the middle, so each column can send its own. A phone has none: its pane already takes the screen.
 */
export function SwapButton({ at, onSwap }: { at: "side" | "stage"; onSwap: () => void }) {
  const says = at === "side" ? SWAP_TO_WORKSPACE : SWAP_TO_SIDE;
  return (
    <Tip says={says}>
      {/* The height of the top bar's words, like the rail's button, so the top bar never grows. Row S19. */}
      <Button tone="quiet" data-trade={at} aria-label={`Swap. ${says}`} onClick={onSwap} className="h-[calc(var(--wx-text-sm)*var(--wx-leading))] shrink-0 max-desk:hidden">
        <span aria-hidden="true">⇄</span>
        Swap
      </Button>
    </Tip>
  );
}

/**
 * The side pane. Row S15, Dec 4: "Tuck." On a desktop it is never gone. Tucked, it is a strip as wide as the largest
 * space that says where the work is, and counts what waits for a yes. The strip is the one control that opens it.
 * Open, the stage gives it room, and its edge drags, row S16. There is no wide mode.
 * On a phone there is no strip: the tabs open it, and it covers the top bar, the glance, and the stage, and leaves the
 * dock in reach. The line beside it is the stage's right edge, never a left stripe, row L5.
 */
export function SidePane({ title, open, onOpen, onClose, status, waiting = 0, trade, kept, tab: given, onTab, children }: SidePaneProps) {
  const count = waiting ? <Count n={waiting} says={yours} /> : null;
  // Step 1.89, row L6: motion answers an action, so a pane that is open as the page opens does not slide in.
  const [first] = useState(open);
  const [moved, setMoved] = useState(false);
  if (open !== first && !moved) setMoved(true);
  const [own, setOwn] = useState<PaneTab>("work");
  const tab = given ?? own;
  const setTab = (t: PaneTab) => {
    setOwn(t);
    onTab?.(t);
  };
  const showing = kept !== undefined && tab === "kept";
  // Row S15, Nate's answer on kept-title: "The title says Kept. The strip says Kept and nothing more". The work's status
  // is the Work tab's, so it is not said beside Kept, open or tucked. What waits for a yes keeps its count, row L4.
  const named = showing ? "Kept" : title;
  const said = showing ? null : status;
  return (
    <aside
      aria-label={title}
      data-region="pane"
      data-state={open ? "open" : "tucked"}
      data-moved={moved ? "" : undefined}
      className={cx(
        "wx-pane flex min-h-0 flex-col overflow-hidden bg-bg desk:col-start-3 desk:w-[var(--wx-pane-width)] desk:data-[state=tucked]:w-[var(--wx-space-7)]",
        open ? "max-desk:z-20 max-desk:col-start-1 max-desk:row-start-1 max-desk:row-end-4 max-desk:w-auto" : "max-desk:hidden",
      )}
    >
      {open ? (
        // The inside keeps the pane's width while the pane slides in, so nothing in it rewraps on the way.
        <div className="flex min-h-0 flex-1 flex-col desk:w-[var(--wx-pane-width)]">
          <header className="flex min-w-0 items-center gap-2 border-b border-border px-3 py-2">
            <h2 data-pane-title="" className="m-0 min-w-0 flex-1 truncate text-sm font-label text-text-2">
              {named}
            </h2>
            {/* Row S15: what waits for a yes keeps its count in view, open or tucked, traded or not. */}
            {count}
            {said ? (
              <span data-pane-status="" className="shrink-0 text-xs text-text-2">
                {said}
              </span>
            ) : null}
            {trade && !trade.held ? <SwapButton at={trade.traded ? "stage" : "side"} onSwap={trade.onTrade} /> : null}
            <button type="button" onClick={onClose} aria-label="Tuck the pane away" className="wx-btn grid size-6 shrink-0 place-items-center rounded-sm text-text-2 hover:text-text max-desk:hidden">
              ›
            </button>
            <button type="button" onClick={onClose} aria-label="Close the pane" className="wx-btn grid size-6 shrink-0 place-items-center rounded-sm text-text-2 hover:text-text desk:hidden">
              ×
            </button>
          </header>
          {kept !== undefined ? (
            <div role="tablist" aria-label="What the pane shows" className="flex gap-1 border-b border-border px-3 py-1">
              {(["work", "kept"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  data-pane-tab={t}
                  onClick={() => setTab(t)}
                  className={cx("wx-btn rounded-sm px-2 py-px text-sm", tab === t ? "bg-bg-2 font-label text-text" : "text-text-2 hover:text-text")}
                >
                  {t === "work" ? "Work" : "Kept"}
                </button>
              ))}
            </div>
          ) : null}
          <div role={kept !== undefined ? "tabpanel" : undefined} aria-label={kept !== undefined ? named : undefined} className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3">
            {showing ? kept : children}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpen}
          data-pane-strip=""
          aria-label={`Open the pane. ${said ? `${named}: ${said}.` : `${named}.`}${waiting ? ` ${waiting} ${waiting === 1 ? yours.one : yours.other}.` : ""}`}
          className="wx-btn grid h-full w-full content-start justify-items-center gap-3 py-3 text-text-2 hover:bg-bg-2 hover:text-text"
        >
          <span aria-hidden="true">‹</span>
          {count}
          <span aria-hidden="true" data-strip-name="" className="wx-upright text-sm font-label">
            {named}
          </span>
          {said ? (
            <span aria-hidden="true" data-pane-status="" className="wx-upright text-xs">
              {said}
            </span>
          ) : null}
        </button>
      )}
    </aside>
  );
}

/**
 * A tab in a phone's top row. home: Needs you, which stays put at the left while the rest scrolls sideways. pin: one a
 * person pinned, with a small mark before its name. A pin has no count, row R7.
 */
export type Tab = { id: string; label: string; count?: number; current?: boolean; home?: boolean; pin?: boolean; onSelect: () => void; near?: (() => void) | undefined; unpin?: () => void };

/**
 * Step 1.84, row S14: how far the row must be scrolled for a tab in it to show whole, or null when it already does. `held`
 * is the room at the left that Needs you keeps, since it stays put over the row. A tab too wide for the room shows its start.
 * Release 0.8.2: a scroll stops at the nearest whole pixel, so a part of one left the tab cut by that part. It is rounded
 * here, to the side that leaves the tab whole.
 */
export function tabScroll({ at, room, held, start, end }: { at: number; room: number; held: number; start: number; end: number }): number | null {
  if (start < at + held || end - start > room - held) {
    const to = Math.max(0, Math.floor(start - held));
    return to === at ? null : to;
  }
  return end > at + room ? Math.ceil(end - room) : null;
}

/**
 * Step 1.84, row S14: the tab a person is on shows whole when a page opens there, as a tap on it always made it. A link
 * opened the page with that tab cut off. The row is watched until the person moves it, since a count or a font can widen a
 * tab after the page has drawn. Once they move it, it is theirs, until they go to another place.
 */
function useTabInView(current: string | undefined, ids: string) {
  useLayoutEffect(() => {
    const tab = current ? [...document.querySelectorAll<HTMLElement>("[data-region='tabs'] [data-tab]")].find((t) => t.dataset.tab === current) : undefined;
    const row = tab?.closest<HTMLElement>("[data-scrolls-x]");
    if (!tab || !row) return undefined;
    const all = [...row.querySelectorAll<HTMLElement>("[data-tab]")];
    const home = all.find((t) => t.dataset.tabHome !== undefined);
    // Needs you stays put, so it is always whole.
    if (tab === home) return undefined;
    const place = () => {
      // Each as wide as it is, to the part of a pixel: clientWidth and offsetWidth are whole ones.
      const seen = row.getBoundingClientRect();
      const left = seen.left - row.scrollLeft;
      const box = tab.getBoundingClientRect();
      // Step 2.20: more names after this one fade the row's right end, step 2.25, so the tab stops short of the fade.
      // Step 2.30: and the names before it fade beside Needs you. At the row's start there are none, and no fade.
      const fade = Number.parseFloat(getComputedStyle(row).getPropertyValue("--wx-space-6")) || 0;
      const to = tabScroll({ at: row.scrollLeft, room: seen.width - (tab === all.at(-1) ? 0 : fade), held: (home?.getBoundingClientRect().width ?? 0) + fade, start: box.left - left, end: box.right - left });
      if (to !== null) row.scrollLeft = to;
    };
    place();
    const watch = new ResizeObserver(place);
    for (const t of [row, ...all]) watch.observe(t);
    const theirs = () => watch.disconnect();
    row.addEventListener("pointerdown", theirs);
    row.addEventListener("wheel", theirs, { passive: true });
    return () => {
      watch.disconnect();
      row.removeEventListener("pointerdown", theirs);
      row.removeEventListener("wheel", theirs);
    };
  }, [current, ids]);
}

/**
 * A phone's top row of places. Nate's Dec 7 handoff, his pick "Bottom corners": the app's places and the person's pins
 * moved up from the tabs row, which is gone. Each name is whole, never cut: the row scrolls sideways instead. The one a
 * person is on is underlined, in ink.
 */
export function PhoneTabs({ tabs }: { tabs: readonly Tab[] }) {
  useTabInView(tabs.find((t) => t.current)?.id, tabs.map((t) => t.id).join(" "));
  return (
    <>
      {tabs.map((t) =>
        t.unpin ? (
          // Step 1.27, Nate's note on phone-unpin: "A phone's press and hold is its right click, row S23. So a hold on a
          // pin's tab offers it too." The menu offers what the tab holds, as the rail's pin row does. The rail's x is
          // the button a tap reaches.
          <span key={t.id} data-menu-target={t.label} className="contents">
            <PhoneTab t={t} />
            <button type="button" hidden data-menu-item={UNPIN} onClick={t.unpin}>
              {UNPIN}
            </button>
          </span>
        ) : t.home ? (
          // Step 2.30: Needs you stays put, on ground of its own, and the names that pass under it fade out beside it.
          <span key={t.id} data-tab-stays="" className="sticky left-0 z-10 flex shrink-0 bg-bg">
            <PhoneTab t={t} />
          </span>
        ) : (
          <PhoneTab key={t.id} t={t} />
        ),
      )}
    </>
  );
}

function PhoneTab({ t }: { t: Tab }) {
  return (
    <button
      type="button"
      data-tab={t.id}
      data-tab-home={t.home ? "" : undefined}
      data-pin-tab={t.pin ? "" : undefined}
      onClick={t.onSelect}
      onPointerEnter={t.near}
      onFocus={t.near}
      aria-current={t.current ? "page" : undefined}
      className={cx(
        // As tall as the sketch's top row, for a thumb.
        "wx-btn relative flex min-h-[calc(var(--wx-space-6)+var(--wx-space-2))] shrink-0 items-center gap-1 px-3 text-sm whitespace-nowrap",
        t.current ? "font-label text-text before:absolute before:inset-x-2 before:bottom-0 before:h-[calc(var(--wx-line)*3)] before:rounded-t-sm before:bg-text" : "text-text-2",
      )}
    >
      {t.pin ? (
        <span aria-hidden="true" className="text-text-2">
          ◦
        </span>
      ) : null}
      {t.label}
      {t.count !== undefined ? <Count n={t.count} says={needsWords} /> : null}
    </button>
  );
}
