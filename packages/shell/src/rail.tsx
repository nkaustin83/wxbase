import type { Ref } from "@wxbase/contracts";
import { Count, cx } from "@wxbase/ui";
import type { MouseEvent, ReactNode } from "react";
import { KEPT_LATE } from "./kept-sync";
import { needsWords } from "./needs";
import type { ProjectNow } from "./project";
import { ProjectSwitch } from "./project-switch";
import { railView, useRailView } from "./rail-view";
import { Sentences } from "./sentences";
import { talkSpot } from "./talk";
import { type UnsentPlace, useUnsentPlaces } from "./unsent";
import { ImageMark } from "./image-mark";

export type RailItem = {
  id: string;
  label: string;
  /** One character before the label, like a dot or a plus. */
  glyph: string;
  /** How many decisions wait here. Row L4: a count, never a dot. */
  count?: number;
  /** Why it is suggested, in a few words. */
  why?: string;
  current?: boolean;
  onSelect: () => void;
  /** Step 2.56: a pointer or the focus is on it. A place whose part comes later asks for it then, so a press waits for less. */
  near?: (() => void) | undefined;
  /**
   * Takes a pin out of the rail. Row S7a, Nate's pick on Dec 5: "An × on the pin when you point at it or it has focus,
   * and Unpin from the rail in its right-click menu." The menu offers the × itself, so it never lives only there.
   */
  unpin?: () => void;
  /** Row S7e: the record a pin stands for, so its menu can offer Open its channel. */
  on?: Ref;
};

/**
 * The app's mark at the top of the rail: a short string, like the D for Demo, or the app's logo mark as an image. Nate,
 * Dec 8: "Lines needs its logo mark there, as an image that takes the look's ink." So the image is drawn in the rail's
 * ink: only its shape shows, never its own colors, and it follows the look, light or dark, as words do.
 * The image is the app's own file, by its address, like an import of an .svg.
 *
 * Its box is a square of 32 px under both spacings, the token mark-box. Nate's answer on mark-box-compact, Dec 8: "32 px
 * under both spacings". A mark drawn on an 8 by 8 grid, as Lines' is, has every grid line on a whole device pixel only
 * when the box's side times the pixel ratio is a multiple of 8, and at 32 px that holds at ratios 1, 1.25, 1.5, and 2.
 * A text mark, like the D, keeps spacing step 6.
 *
 * The image comes from the page's own origin: a file the app serves itself, or an import its build turns into a data
 * address. An image from another origin draws nothing: the rail refuses it, as a CSS mask would have. Step 1.39 puts
 * the box on a whole device pixel and draws the mark at the screen's own pixels, in image-mark.tsx.
 */
export type AppMark = string | { image: string };

export type RailProps = {
  app: { name: string; scope: string; mark: AppMark };
  /** The first item: what needs you, with its count. */
  needsYou: RailItem;
  /** The app's own places. Row S1, Nate's pick on Dec 5: a group of their own, above Pinned. */
  places: RailItem[];
  /** What this person pinned, and only that. Each one comes out. Row S7a. */
  pinned: RailItem[];
  suggested: RailItem[];
  current: RailItem[];
  /**
   * Step 1.31, Nate's answer on unsent-new-tab: where words wait, not sent, each place a row. The rail reads the places
   * itself and asks the app for the rows, so only this group draws again as a person types.
   */
  unsent?: (places: readonly UnsentPlace[]) => RailItem[];
  /**
   * Settings, as the rail shows it in its own column. Nate on Dec 7: "The rail stays. It will be important with other
   * apps and is where settings will live." Its row is the rail's last, under Current work. Planning's lean, asked as
   * settings-place.
   */
  settings?: ReactNode;
  /** Step 2.11: the project the page is in, and the rest. With two or more, the scope line is the button that switches. */
  project?: ProjectNow | null | undefined;
  /** Step 2.14: what waits on Settings' own pages, on its row, and whether one of them is on the stage. */
  settingsRow?: { count: number; current: boolean } | undefined;
  /** Step 2.14: the app's own foot, the last thing in the rail. It stays at the bottom while the rest scrolls, in Settings too. */
  foot?: ReactNode;
  /** Step 2.12: something this person kept is not on the app's server yet. Left out, the app keeps nothing there. */
  late?: boolean | undefined;
};

export const UNPIN = "Unpin from the rail";

/** Before a pin goes, focus moves to the next pin, or the one before, or the group's heading, so it is never lost. */
function keepFocus(e: MouseEvent<HTMLButtonElement>) {
  const pin = e.currentTarget.closest("[data-rail-pin]");
  if (!pin) return;
  const others = [...(pin.parentElement?.querySelectorAll<HTMLElement>("[data-rail-pin]") ?? [])];
  const at = others.indexOf(pin as HTMLElement);
  const to = others[at + 1] ?? others[at - 1];
  (to?.querySelector<HTMLElement>("[data-rail-go]") ?? pin.closest("section")?.querySelector<HTMLElement>("h2"))?.focus();
}

function Item({ item }: { item: RailItem }) {
  const { unpin } = item;
  // Step 1.104: a row that is tinted, the one you are on or point at, draws its mark and its x in the row's own ink. The quiet
  // ink on the tint was 3.77 to 1 in Sesh-M classic's light, and words need 4.5.
  // Step 1.101: a pin keeps room for its x at the right. The class for it made no rule, so a long name ran under the x.
  const go = (
    <button
      type="button"
      data-rail-go=""
      onClick={item.onSelect}
      onPointerEnter={item.near}
      onFocus={item.near}
      aria-current={item.current ? "page" : undefined}
      className={cx("wx-btn group peer flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-sm text-rail-text hover:bg-rail-border", item.current && "bg-rail-border", unpin && "pr-[calc(var(--wx-space-6)+var(--wx-space-1)*2)]")}
    >
      <span aria-hidden="true" className={cx("w-4 shrink-0 text-center font-num text-xs", item.current ? "text-rail-text" : "text-rail-text-2 group-hover:text-rail-text")}>
        {item.glyph}
      </span>
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.count !== undefined ? <Count n={item.count} says={needsWords} /> : null}
    </button>
  );
  return (
    <>
      {unpin ? (
        <div data-rail-pin="" data-menu-target={item.label} className="relative">
          {item.on ? <span ref={talkSpot(item.on)} data-talk-spot="" hidden /> : null}
          {go}
          <button
            type="button"
            data-unpin=""
            data-menu-item={UNPIN}
            aria-label={`${UNPIN}: ${item.label}`}
            title={UNPIN}
            onClick={(e) => {
              keepFocus(e);
              unpin();
            }}
            className={cx("wx-btn wx-unpin absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded-sm hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)]", item.current ? "text-rail-text" : "text-rail-text-2 peer-hover:text-rail-text hover:text-rail-text")}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ) : (
        go
      )}
      {item.why ? <p className="m-0 mb-1 pl-7 text-xs text-rail-text-2"><Sentences words={item.why} /></p> : null}
    </>
  );
}

function Group({ title, items, empty = "Nothing yet." }: { title: string; items: RailItem[]; empty?: string }) {
  return (
    // One column that never grows past the rail. A grid's own column would grow to fit a long name, and push the rows past the rail.
    <section aria-label={title} className="grid grid-cols-1 gap-px">
      {/* It takes focus, but not a Tab, when the last pin in it is taken out. */}
      <h2 tabIndex={-1} className="m-0 mt-3 mb-1 px-2 text-xs font-label tracking-label text-rail-text-2 outline-none">
        {title}
      </h2>
      {items.length ? items.map((i) => <Item key={i.id} item={i} />) : (
        <p className="m-0 px-2 text-xs text-rail-text-2">
          <Sentences words={empty} />
        </p>
      )}
    </section>
  );
}

/**
 * Step 1.31: Words not sent, under Current work, and only while words wait in a place that is closed. Nate: "It is the
 * drafts list every mail and chat tool has." So, as there, the words changed last are first. It also answers where words
 * went after a float's cross. His answer on unsent-rail-words: names only, since the rail is always on screen.
 */
function UnsentGroup({ rows }: { rows: (places: readonly UnsentPlace[]) => RailItem[] }) {
  const waiting = useUnsentPlaces();
  const items = rows(waiting);
  return items.length ? <Group title="Words not sent" items={items} /> : null;
}

/** The rail: what needs you, then Places, Pinned, Suggested, Current work, and Words not sent. Row S1, as amended. */
export function Rail({ foot, ...p }: RailProps) {
  return (
    <>
      <RailBody {...p} />
      {foot ? (
        // It covers the rail's own padding under it, so no row shows between the two as the rail scrolls.
        <div data-rail-foot="" className="sticky -bottom-3 z-20 -mx-2 mt-auto -mb-3 border-t border-rail-border bg-rail-bg px-2 py-2">
          {foot}
        </div>
      ) : null}
    </>
  );
}

function RailBody({ app, needsYou, places, pinned, suggested, current, unsent, settings, settingsRow, project, late }: Omit<RailProps, "foot">) {
  const view = useRailView();
  if (settings && view === "settings") {
    return (
      <section aria-label="Settings" data-rail-settings-view="" className="grid content-start gap-3">
        <div className="flex items-center gap-2 px-2 py-1">
          <h2 tabIndex={-1} className="m-0 min-w-0 flex-1 text-sm font-label">
            Settings
          </h2>
          <button type="button" data-rail-back="" onClick={() => railView.set("rail")} className="wx-btn rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-2 py-px text-sm">
            Back to the rail
          </button>
        </div>
        <div className="px-2">{settings}</div>
      </section>
    );
  }
  return (
    <>
      <div className="mb-2 flex items-center gap-2 px-2 py-1">
        {typeof app.mark === "string" ? (
          <span aria-hidden="true" data-mark="" className="grid size-6 shrink-0 place-items-center rounded-sm bg-rail-border font-num text-xs">
            {app.mark}
          </span>
        ) : (
          <ImageMark image={app.mark.image} />
        )}
        <span className="grid min-w-0">
          <b className="truncate text-sm font-label">{app.name}</b>
          {project && project.all.length > 1 ? <ProjectSwitch project={project} /> : <span className="truncate text-xs text-rail-text-2">{app.scope}</span>}
        </span>
      </div>
      <Item item={needsYou} />
      <Group title="Places" items={places} />
      <Group title="Pinned" items={pinned} empty="Nothing yet. What you pin shows here." />
      <Group title="Suggested" items={suggested} empty="Nothing yet. What you open often shows here." />
      <Group title="Current work" items={current} />
      {unsent ? <UnsentGroup rows={unsent} /> : null}
      {settings ? (
        // Not a place, so a press opens Settings in the rail and never closes a phone's rail.
        <button type="button" data-rail-settings="" aria-current={settingsRow?.current ? "page" : undefined} onClick={() => railView.set("settings")} className={cx("wx-btn group mt-3 flex w-full items-center gap-2 rounded-sm border-t border-rail-border px-2 pt-3 pb-1 text-left text-sm text-rail-text hover:bg-rail-border", settingsRow?.current && "bg-rail-border")}>
          <span aria-hidden="true" className="w-4 shrink-0 text-center font-num text-xs text-rail-text-2 group-hover:text-rail-text">
            ⚙
          </span>
          <span className="min-w-0 flex-1">Settings</span>
          {settingsRow?.count ? <Count n={settingsRow.count} says={needsWords} /> : null}
        </button>
      ) : null}
      {/* Last in the rail, so it moves nothing when it comes. The box is there before its words, so a reader hears them. */}
      {late === undefined ? null : (
        <p role="status" data-kept-late={late ? "" : undefined} className={cx("m-0 px-2 text-xs text-rail-text-2", late && "pt-2")}>
          {late ? <Sentences words={KEPT_LATE} /> : null}
        </p>
      )}
    </>
  );
}
