import type { EntityView, HistoryEntry, Ref } from "@wxbase/contracts";
import { Button, cx, Tag } from "@wxbase/ui";
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FilterMenu } from "./filter-menu";
import { Said } from "./mention";
import { Sentences } from "./sentences";
import { opensRef } from "./opens";
import { Stopped, type WayBack } from "./stopped";
import { OnStrip, useFilterDoor, useStripSlot, useStripWay } from "./strip";
import { keepClear } from "./stuck";
import { TalkMark } from "./talk";

/** The Brief's index is in the phone's form when it spans the whole frame, above the feed. */
const stacked = (index: HTMLElement): boolean => index.getBoundingClientRect().width >= (index.parentElement?.getBoundingClientRect().width ?? Infinity) - 1;

// The five layout frames. Each one is the room, before the furniture: steps 1.7 to 1.10 fill them.
// Row S12: the Brief's stage scrolls, and no other layout's does. Each of the others fits its stage,
// and a long list inside one scrolls in its own region, never the page.

/**
 * The Brief: the feed, and beside it the index. On a phone the index sits above the feed. Step 1.7 builds both.
 * Row S16, Dec 4: the stage decides, not the window. Side by side, the feed never gets narrower than a card's verbs on
 * one row, and the index gives way down to its floor. A stage too narrow for both gets the phone's form.
 */
/**
 * Step 1.25: a desktop's door to the filter icon's menu, at the head of the Brief's list. Planning's lean, asked as
 * desktop-filter-place. On, it is filled, in ink, as the phone's icon is: not blue, row L7, and not a count, row L4.
 */
function FilterDoorButton() {
  const door = useFilterDoor();
  // Step 1.27, Nate's note on desktop-filter-place: the menu opens under its door, as wide as its pills need, so the
  // cards stay in view and change as he picks. A press anywhere else closes it, as Done and Esc do.
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(door);
  useEffect(() => {
    latest.current = door;
  });
  const opened = !!door?.opened;
  useEffect(() => {
    if (!opened) return undefined;
    const away = (e: PointerEvent) => {
      if (e.target instanceof Node && !box.current?.contains(e.target)) latest.current?.close();
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [opened]);
  if (!door) return null;
  return (
    <div ref={box} className="relative flex justify-end pb-1">
      <button
        type="button"
        data-filter-door=""
        data-on={door.on ? "" : undefined}
        aria-haspopup="dialog"
        aria-expanded={door.opened}
        aria-label={`Filter and sort${door.on ? ". A filter is on." : ""}`}
        onClick={door.opened ? door.close : door.open}
        className={cx("wx-btn rounded-sm px-2 py-px text-sm", door.on ? "bg-text text-bg" : "text-text-2 hover:bg-bg-2 hover:text-text")}
      >
        Filter and sort
      </button>
      {door.opened ? <FilterMenu strip={door.strip} body={door.body} onDone={door.close} className="absolute top-full right-0 z-50 w-max max-w-[90cqw] rounded-lg border" /> : null}
    </div>
  );
}

/**
 * Step 1.35, row S16, Nate's pick on Dec 7: "A small switch on the second column flips it between the feed and the
 * index." In Split the Brief shows one of the two, with the switch at its top.
 */
export type BriefOnly = { only: "feed" | "index"; onOnly: (only: "feed" | "index") => void };

export function BriefFrame({ feed, index, onCover, split }: { feed: ReactNode; index: ReactNode; onCover?: (px: number) => void; split?: BriefOnly | undefined }) {
  // In the phone's form the index is a strip that stays at the top as the feed scrolls. It sits flush with the stage's
  // top, and a card brought into view lands below it, never under it. `onCover` hears how tall it is.
  const stays = useCallback((el: HTMLElement | null) => (el ? keepClear(el, "top", () => stacked(el), onCover) : undefined), [onCover]);
  // On a phone the index is the strip, the shell's own row under the top row, so nothing in the page sits over the feed.
  // Nate's Dec 7 handoff: "That X ticker feed could be the index from desktop brief but on mobile."
  const slot = useStripSlot();
  const way = useStripWay();
  const door = useFilterDoor();
  if (split) {
    const tab = (which: "feed" | "index", says: string) => (
      <button
        type="button"
        role="tab"
        data-brief-only={which}
        aria-selected={split.only === which}
        onClick={() => split.onOnly(which)}
        className={cx("wx-btn rounded-sm px-2 py-0 text-sm", split.only === which ? "bg-text text-bg" : "text-text-2 hover:text-text")}
      >
        {says}
      </button>
    );
    return (
      <div data-frame-layout="brief" data-split-only={split.only} className="grid gap-3">
        <div role="tablist" aria-label="Show" className="flex gap-1">
          {tab("feed", "Feed")}
          {tab("index", "Index")}
        </div>
        {split.only === "feed" ? (
          <div className="grid min-w-0 gap-4">{feed}</div>
        ) : (
          <nav aria-label="Index" className="min-w-0">
            {index}
          </nav>
        )}
      </div>
    );
  }
  if (slot) {
    return (
      <div data-frame-layout="brief" className="grid gap-3">
        <div className="grid min-w-0 gap-4">{feed}</div>
        <OnStrip>
          {/* The strip's line runs edge to edge, so it is the strip's own, not the list's inside its padding. */}
          <nav aria-label="Index" data-strip-index="" className="min-w-0 border-b border-border px-3 [&_ol]:border-b-0">
            {index}
          </nav>
        </OnStrip>
      </div>
    );
  }
  return (
    <div data-frame-layout="brief" className="grid grid-cols-[minmax(min-content,1.6fr)_minmax(calc(var(--wx-space-7)*4),1fr)] items-start gap-5 @max-wide:grid-cols-[minmax(0,1fr)] @max-wide:gap-3">
      <div className="grid min-w-0 gap-4 @max-wide:order-2">{feed}</div>
      {/* Step 1.24: with the strip set to None, a narrow stage shows no strip either, as a phone does. Step 1.25: the
          door to the filter stays, so a desktop can always reach the menu that brings the strip back. */}
      {/* Step 1.43, Nate's walkthrough: "The pane cuts off the Brief's strip/count slightly". In the narrow form the index
          runs to the stage's edges, as a phone's strip does: its background covers what scrolls under it, and its list
          scrolls to the edge, with the stage's padding inside the scroll, so nothing is cut short of the edge. */}
      <aside ref={stays} aria-label="Index" data-index="" className={cx("min-w-0 @wide:sticky @wide:top-0 @max-wide:sticky @max-wide:-top-3 @max-wide:z-10 @max-wide:order-1 @max-wide:-mx-4 @max-wide:bg-bg @max-wide:px-4", way === "none" && !door && "@max-wide:hidden")}>
        <FilterDoorButton />
        <div data-index-list="" className={cx("@max-wide:-mx-4 @max-wide:[&>ol]:scroll-px-4 @max-wide:[&>ol]:px-4", way === "none" && "@max-wide:hidden")}>
          {index}
        </div>
      </aside>
    </div>
  );
}

/**
 * A Collection: a list of things. Its filters and bulk bar sit still. The list scrolls in its own region. Row S5: a
 * filter or a pick that does nothing is a dead end, so an app with none leaves those places out, and nothing is drawn.
 */
export function CollectionFrame({ filters, bulk, list, side }: { filters?: ReactNode; bulk?: ReactNode; list: ReactNode; side?: ReactNode }) {
  const listBox = (
    <div data-scroll-region="" className="min-h-0 overflow-auto rounded-lg border border-border bg-surface">
      {list}
    </div>
  );
  const bars = (filters ? 1 : 0) + (bulk ? 1 : 0);
  return (
    <div data-frame-layout="collection" className={cx("grid h-full min-h-0 gap-3", bars === 2 ? "grid-rows-[auto_auto_minmax(0,1fr)]" : bars === 1 ? "grid-rows-[auto_minmax(0,1fr)]" : "grid-rows-[minmax(0,1fr)]")}>
      {filters ? <div className="flex min-w-0 flex-wrap gap-2">{filters}</div> : null}
      {bulk ? <div className="min-w-0">{bulk}</div> : null}
      {side ? (
        // A tree beside the list, as a Collection may have, row S7e. On a narrow stage, the list alone.
        <div className="grid min-h-0 gap-3 @wide:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
          <div data-scroll-region="" data-collection-side="" className="min-h-0 overflow-auto @max-wide:hidden">
            {side}
          </div>
          {listBox}
        </div>
      ) : (
        listBox
      )}
    </div>
  );
}

/**
 * Reset everything a surface could inherit, so the shell never styles it. Row S11. One thing passes, step 1.80: whether the
 * page is light or dark. A surface that draws with the system's own colors read black on a dark page without it, since
 * `all:initial` took that with the rest. It is no style: a surface with colors of its own draws as it did.
 */
const RESET = ":host{all:initial;display:block;color-scheme:inherit;}";

/**
 * Step 1.53, row S11, Nate's pick on canvas-parts, Dec 9: "A sheet of the base parts' styles that a Canvas may choose to
 * take". The base's parts draw from the page's own sheet: its utilities, its tokens, and the parts' styles. So a surface
 * that asks gets a copy of that sheet, made as it opens, and the page's type on its host. The parts then draw from the
 * very styles the page draws them with, and cannot drift from them at a release. The look and the mode reach it as they
 * reach the page, through the tokens' custom properties, which a shadow root inherits.
 */
const PAGE_TYPE = ":host{font-family:var(--wx-font-ui);font-size:var(--wx-base);line-height:var(--wx-leading);color:var(--wx-text);}";
function sheetOf(text: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(text);
  return sheet;
}
/** The page's own sheets, copied. A sheet from another origin cannot be read, so it is left out. */
function pageSheets(): CSSStyleSheet[] {
  const out: CSSStyleSheet[] = [];
  for (const s of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = s.cssRules;
    } catch {
      continue;
    }
    out.push(sheetOf(Array.from(rules, (r) => r.cssText).join("\n")));
  }
  return out;
}
/** Gives a surface's shadow root its sheets. Outside the component, so the compiler sees no state changed in it. */
function adopt(root: ShadowRoot, sheets: CSSStyleSheet[]) {
  root.adoptedStyleSheets = sheets;
}
/** In this order: nothing inherited, then the page's sheets and type, then the surface's own, which wins. */
const partsSheets = (css: string): CSSStyleSheet[] => [sheetOf(RESET), ...pageSheets(), sheetOf(PAGE_TYPE), sheetOf(css)];

/**
 * Mounts an app's own surface where the shell cannot reach it: in a shadow root that inherits nothing.
 * Row S11: the shell frames an app's own surface and never styles it. The surface brings its own CSS. From step 1.53, a
 * surface that asks, `parts`, takes the page's own sheet too, so the base's parts draw in it as they draw on the page.
 * One that does not ask gets nothing of the base's, as before.
 */
export function CanvasSurface({ label, css, parts = false, children }: { label: string; css: string; parts?: boolean | undefined; children: ReactNode }) {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useCallback((el: HTMLDivElement | null) => {
    if (el) setRoot(el.shadowRoot ?? el.attachShadow({ mode: "open" }));
  }, []);
  useEffect(() => {
    if (root) adopt(root, parts ? partsSheets(css) : []);
  }, [root, parts, css]);
  return (
    <div ref={host} role="region" aria-label={label} data-wx-canvas="" data-wx-canvas-parts={parts ? "" : undefined} className="min-h-0 overflow-auto">
      {root
        ? createPortal(
            <>
              {parts ? null : <style>{RESET + css}</style>}
              {children}
            </>,
            root,
          )
        : null}
    </div>
  );
}

/**
 * Canvas: an app's own surface, like SUPE's Gantt, framed by the shell and never styled by it. Row S11. Step 1.45, row
 * S14: in a mount the surface has its own boundary, around the surface and outside its own styles, so what says it
 * stopped is drawn in the shell's look. The frame's line, which names the surface, stays.
 */
export function CanvasFrame({ app, what, css, parts, guard, children }: { app: string; what: string; css: string; parts?: boolean | undefined; guard?: { back: WayBack; plant?: ReactNode } | undefined; children: ReactNode }) {
  const surface = (
    <CanvasSurface label={`${what}, owned by ${app}`} css={css} parts={parts}>
      {children}
    </CanvasSurface>
  );
  return (
    <div data-frame-layout="canvas" className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-lg border border-border bg-surface">
      <p className="m-0 flex flex-wrap gap-x-3 border-b border-border px-3 py-2 font-num text-xs text-text-2">
        <b className="font-normal text-text">
          {what}, owned by {app}.
        </b>
      </p>
      {guard ? (
        <Stopped region="surface" back={guard.back} plant={guard.plant}>
          {surface}
        </Stopped>
      ) : (
        surface
      )}
    </div>
  );
}

/** Run: pieces of work over time. Row W2. The work pane's three lists come at step 1.9. */
export function RunFrame({ runs }: { runs: ReactNode }) {
  return (
    <div data-frame-layout="run" className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)]">
      <div data-scroll-region="" className="grid min-h-0 content-start gap-2 overflow-auto">
        {runs}
      </div>
    </div>
  );
}

/**
 * Record: one thing, all the way down. Row S14, as amended Dec 4. Its crumb, title, badges, and actions, then its sections
 * and its own history. It does not scroll as a page: on a desktop the sections and the history each scroll in their own
 * panel, and on a phone the two share one. Discussion and lock state wait for the ports that need them.
 * Row S5: every row and every step of the crumb opens what it names.
 * Row S22, Nate's pick on Dec 5: "A worded button in the record's header that names where it goes, like Back to the
 * Brief." It comes first in the header, and the app gives its words and what it does.
 * Row S7e, Nate's pick on Dec 5: a channel shows "In its record's float and full record". Open its channel sits at the end
 * of the header's buttons, apart from the record's actions, since talk is not doing. It opens the record's float on its
 * channel, beside the page.
 */
/** Row S22: the way back, worded, first in a record's header. */
export const AwayButton = ({ away }: { away: { label: string; go: () => void } }) => (
  <Button tone="quiet" edge="start" data-record-away="" onClick={away.go} className="w-fit max-w-full justify-start">
    <span aria-hidden="true">←</span>
    <span className="truncate">{away.label}</span>
  </Button>
);

/** Step 2.11: a record that could not be read, in the gone record's form. It is not called gone, since the app did not say so. */
export function UnreadRecord({ away, again }: { away: { label: string; go: () => void }; again: () => void }) {
  const titleId = useId();
  return (
    <article data-frame-layout="record" data-not-read="" aria-labelledby={titleId} className="grid content-start justify-items-start gap-3">
      <header className="grid min-w-0 gap-1">
        <AwayButton away={away} />
        <h1 id={titleId} className="m-0 font-display text-xl font-label wrap-anywhere">
          This record could not be read
        </h1>
      </header>
      <Button onClick={again}>Try again</Button>
    </article>
  );
}

/**
 * Row S7e: what is gone stays, and says so. A Record place whose record is gone says it is gone, with the name it had
 * when the app still knows it, and never shows another record. Its channel, if it has talk, opens read only.
 */
export function GoneRecord({ name, away, talk }: { name?: string | undefined; away?: { label: string; go: () => void }; talk?: { open: (from: DOMRect) => void } | undefined }) {
  const titleId = useId();
  return (
    <article data-frame-layout="record" data-record-gone="" aria-labelledby={titleId} className="grid content-start gap-3">
      <header className="grid min-w-0 gap-1">
        {away ? <AwayButton away={away} /> : null}
        {/* Step 1.62, row S14: the record's name is the page's own heading, so the shell draws none. */}
        <h1 id={titleId} className="m-0 font-display text-xl font-label wrap-anywhere">
          {name ?? "This record is gone"}
        </h1>
        {/* With no name to give, the heading has said it, and it is not said twice. */}
        {name || talk ? <p className="m-0 text-text-2"><Sentences words={[name && "This record is gone.", talk && "Its talk stays, read only."].filter(Boolean).join(" ")} /></p> : null}
        {talk ? (
          <div className="flex flex-wrap gap-2 pt-1">
            <Button tone="quiet" edge="start" data-record-talk="" onClick={(e) => talk.open(e.currentTarget.getBoundingClientRect())}>
              Open its channel
            </Button>
          </div>
        ) : null}
      </header>
    </article>
  );
}

export function RecordFrame({
  view,
  history,
  actions,
  onOpen,
  away,
  talk,
}: {
  view: EntityView;
  history: readonly HistoryEntry[];
  actions: ReactNode;
  onOpen: (r: Ref, from?: DOMRect) => void;
  away?: { label: string; go: () => void };
  /** Row S7e: the record's channel, when the app keeps one for it. */
  talk?: { open: (from: DOMRect) => void } | undefined;
}) {
  const titleId = useId();
  // Step 1.24: on a phone a record's strip is its sections, by name, and its history. A press brings one into view.
  const sectionsId = useId();
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start" });
  return (
    <article data-frame-layout="record" aria-labelledby={titleId} className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3">
      <OnStrip>
        <nav aria-label="Its sections" data-strip-sections="" className="flex h-[calc(var(--wx-space-6)+var(--wx-space-2)+var(--wx-line))] items-center gap-2 overflow-x-auto border-b border-border px-3 [scrollbar-width:none]">
          {view.sections.map((s, i) => (
            <button key={s.label ?? i} type="button" data-section-pill="" onClick={() => go(`${sectionsId}-${i}`)} className="wx-btn shrink-0 rounded-full border border-border-2 px-3 py-px text-sm whitespace-nowrap text-text-2 hover:text-text">
              {s.label ?? view.title}
            </button>
          ))}
          <button type="button" data-section-pill="" onClick={() => go(`${sectionsId}-history`)} className="wx-btn shrink-0 rounded-full border border-border-2 px-3 py-px text-sm whitespace-nowrap text-text-2 hover:text-text">
            Its history
          </button>
        </nav>
      </OnStrip>
      <header className="grid min-w-0 gap-1">
        {away ? <AwayButton away={away} /> : null}
        <nav aria-label="Where this is" className="flex min-w-0 flex-wrap gap-1 font-num text-xs text-text-2">
          {view.crumb.map((c) => (
            <button key={`${c.app}/${c.type}/${c.id}`} type="button" ref={opensRef(c)} onClick={(e) => onOpen(c, e.currentTarget.getBoundingClientRect())} className="wx-btn wx-opens max-w-full truncate hover:text-text">
              {c.label}
            </button>
          ))}
        </nav>
        {/* Step 1.62, row S14: the record's title is the page's own heading, so the shell draws none. */}
        <h1 id={titleId} className="m-0 font-display text-xl font-label wrap-anywhere">
          {view.title}
          <TalkMark of={view.ref} />
        </h1>
        <div className="flex flex-wrap gap-2">
          {view.badges.map((b) => (
            <Tag key={b.label} tone={b.tone ?? "plain"}>
              {b.label}
            </Tag>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {actions}
          {talk ? (
            <Button tone="quiet" edge="end" data-record-talk="" className="ml-auto" onClick={(e) => talk.open(e.currentTarget.getBoundingClientRect())}>
              Open its channel
            </Button>
          ) : null}
        </div>
      </header>
      {/* Step 1.61: on a phone the body scrolls, and its two parts keep their own height. With min-h-0 there, the rows shrank
          to the screen and the history was drawn over the sections. Only on a desktop, where each part scrolls, is it 0. */}
      <div className="grid min-h-0 content-start gap-3 overflow-auto @wide:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] @wide:content-stretch @wide:overflow-hidden">
      {/* Step 2.15, row S17, as a float's rows since step 1.103: a name takes what it needs and its value the rest. They had a share
          each, so a value broke beside empty room. The sections share the columns, so their values start in one line. */}
      <div data-scroll-region="" data-record-panel="sections" className="grid grid-cols-[minmax(0,max-content)_minmax(0,max-content)_minmax(0,1fr)] content-start gap-y-3 @wide:min-h-0 @wide:overflow-auto">
        {view.sections.map((s, i) => (
          <section key={s.label ?? i} id={`${sectionsId}-${i}`} aria-label={s.label ?? view.title} className="col-span-full grid scroll-mt-1 grid-cols-subgrid rounded-lg border border-border bg-surface">
            {s.label ? <h3 className="col-span-full m-0 border-b border-border px-3 py-2 text-sm font-label text-text-2">{s.label}</h3> : null}
            <ul className="col-span-full m-0 grid list-none grid-cols-subgrid p-0">
              {s.rows.map((r) => (
                <li key={r.label} className="col-span-full grid grid-cols-subgrid border-b border-border last:border-b-0">
                  <button
                    type="button"
                    data-row=""
                    ref={opensRef(r.opens)}
                    onClick={(e) => onOpen(r.opens, e.currentTarget.getBoundingClientRect())}
                    aria-label={`${r.label}: ${r.value}. Opens ${r.opens.label}.`}
                    className="wx-btn wx-ring-in col-span-full grid grid-cols-subgrid px-3 py-2 text-left text-sm hover:bg-bg-2"
                  >
                    <span className="pr-4 text-text-2 wrap-anywhere">{r.label}</span>
                    <span className="wrap-anywhere"><Sentences words={r.value} /></span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section id={`${sectionsId}-history`} data-scroll-region="" data-record-panel="history" aria-label="Its history" className="grid scroll-mt-1 content-start rounded-lg border border-border bg-surface @wide:min-h-0 @wide:overflow-auto">
        <h3 className="m-0 border-b border-border px-3 py-2 text-sm font-label text-text-2">Its history</h3>
        {history.length ? (
          <ol className="m-0 grid list-none p-0">
            {[...history].reverse().map((h) => (
              <li key={h.id} className="grid gap-px border-b border-border px-3 py-2 text-sm last:border-b-0" data-history-line="">
                <span className="wrap-anywhere">
                  <Said s={h.did} />
                </span>
                <span className="text-xs text-text-2">
                  {h.who.name}, {new Date(h.at).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="m-0 px-3 py-2 text-sm text-text-2">Nothing has happened to it yet.</p>
        )}
      </section>
      </div>
    </article>
  );
}
