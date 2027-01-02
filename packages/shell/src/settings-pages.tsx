// Step 2.14, row S25. Settings' own pages. The app gives each a name, a body and a count, and gives only the ones this person may
// see. A page is a place: it is on the stage, with its own address and one step in Back, and the rail shows Settings beside it.
import { isPage } from "@wxbase/contracts";
import { Button, Count } from "@wxbase/ui";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { AwayButton } from "./layouts";
import { needsWords } from "./needs";
import type { Place } from "./places";
import { railView } from "./rail-view";
import { Sentences } from "./sentences";
import { SettingsGroup } from "./settings-panel";
import type { WayBack } from "./stopped";

/** One page of Settings, from the app. */
export type SettingsPage = {
  /** A lowercase word that never changes, like people. Its address is ?settings=people. */
  id: string;
  /** Its name in Settings, the crumb, Find anything, and at the top of the page. The body does not say it again. */
  name: string;
  /** What is on it. It is drawn on the page itself, with the base's own parts and the page's fonts. */
  body: ReactNode;
  /** How many things on it wait for this person, row L7. It shows on its row, and on Settings' own row in the rail. */
  count?: number | undefined;
  /** The heading its row stands under in Settings. With none, the app's name. */
  group?: string | undefined;
  /**
   * Given while the page holds something this person would lose, like a key that is shown once. The base calls it in place of
   * taking them off the page, by any row or button of its own. Call go once they have said yes. The browser's own Back does not ask.
   */
  asks?: ((go: () => void) => void) | undefined;
};

/** The page a place is, by its id, or null when it is another place. */
export const pageOf = (p: Place): string | null => (p.of && isPage(p.of) ? p.of.id : null);
/** A page as a place. Its layout is a Canvas, the app's own surface, which holds the work at the side. */
export const pagePlace = (id: string): Place => ({ layout: "canvas", of: { app: "wx", type: "settings", id } });
export const pageGiven = (pages: readonly SettingsPage[] | undefined, id: string | null): SettingsPage | null => (id === null ? null : (pages?.find((p) => p.id === id) ?? null));
/** What waits on every page, for Settings' own row in the rail. */
export const pagesCount = (pages: readonly SettingsPage[] | undefined): number => (pages ?? []).reduce((n, p) => n + (p.count ?? 0), 0);
/** Each page in Find anything, where nothing beside its name says that it is in Settings. */
export const pagesFound = (pages: readonly SettingsPage[] | undefined, go: (to: Place) => void) => (pages ?? []).map((p) => ({ id: `settings-${p.id}`, label: `${p.name}, in Settings`, go: () => go(pagePlace(p.id)) }));

/** The pages under their headings, in the app's order. */
const groupsOf = (pages: readonly SettingsPage[], app: string): [string, SettingsPage[]][] => {
  const groups = new Map<string, SettingsPage[]>();
  for (const p of pages) groups.set(p.group ?? app, [...(groups.get(p.group ?? app) ?? []), p]);
  return [...groups];
};

/** Settings' rows, one for each page, under the person's own settings. */
export function PageRows({ pages, app, at, open }: { pages: readonly SettingsPage[]; app: string; at: string | null; open: (id: string) => void }) {
  return groupsOf(pages, app).map(([title, its]) => (
    <SettingsGroup key={title} title={title}>
      <ul className="-mx-2 m-0 grid list-none gap-px p-0">
        {its.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              data-rail-go=""
              data-settings-row={p.id}
              aria-current={p.id === at ? "page" : undefined}
              onClick={() => open(p.id)}
              className={`wx-btn group flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-sm text-rail-text hover:bg-rail-border ${p.id === at ? "bg-rail-border" : ""}`}
            >
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {p.count ? <Count n={p.count} says={needsWords} /> : null}
              <span aria-hidden="true" className={p.id === at ? "text-rail-text" : "text-rail-text-2 group-hover:text-rail-text"}>
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
    </SettingsGroup>
  ));
}

/** What an address for a page the app did not give says. The app gives only the ones this person may see. */
const NOT_OPEN = "This page is not open to you, or it is not here any more.";

/** A page on the stage: the way back, its name, and its body. */
export function PageFrame({ page, away }: { page: SettingsPage | null; away: WayBack }) {
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);
  const id = page?.id;
  // A page a person goes to has the focus, so at the keyboard, or hearing it, they are where it begins. One opened by its address
  // is read from the top, as any page is, and its name wears no ring.
  useEffect(() => {
    if (navigator.userActivation?.hasBeenActive !== false) title.current?.focus({ preventScroll: true });
  }, [id]);
  return (
    <article data-frame-layout="page" data-settings-page={id ?? ""} aria-labelledby={titleId} className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3">
      <header className="grid min-w-0 justify-items-start gap-1">
        <AwayButton away={away} />
        <h1 ref={title} id={titleId} tabIndex={-1} className="m-0 font-display text-xl font-label wrap-anywhere outline-none">
          {page ? page.name : "Settings"}
        </h1>
      </header>
      <div data-scroll-region="" className="max-h-full w-full self-start overflow-y-auto rounded-lg border border-border bg-surface">
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 p-4 max-desk:p-3">
          {page ? (
            page.body
          ) : (
            <p data-page-not-open="" className="m-0 text-text-2">
              <Sentences words={NOT_OPEN} />
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * On a desktop the rail shows Settings beside its page, as a list beside what it opens. Leaving the page puts back what the rail
 * showed before it. A phone's rail closes as the page comes.
 */
export function besidePage(open: boolean, phone: boolean) {
  if (!open || phone) return;
  const was = railView.get();
  railView.set("settings");
  return () => railView.set(was);
}

/** One button in a line's words. */
export type Press = { label: string; go: () => void };
/** Step 2.14: a line over a place, from the app, like "What waits for you shows here once you sign in." with Sign in. */
export type PlaceNote = { says: string; press?: Press | undefined };
/** Step 2.14: a place the app is still reading, or could not read. These words stand in its place, with a button that reads it again. */
export type PlaceWaits = { state: "reading" | "unread"; says: string; press?: Press | undefined };

/** Step 2.17: the same for a record's own page, with the name the record was asked for by. */
export type RecordWaits = PlaceWaits & { name: string };

const READING_RECORD = "Reading the record.";
type Waited = { key: string; name: string; says: string };
/**
 * Step 2.17: what stands in the record's stead. The app's words while it gives them. After them, the record is asked for, and until it is
 * here the page keeps the name, the way back and the room over the ask box. Else each would go for a moment and come back.
 */
export function useRecordWaits(key: string, now: RecordWaits | null, unread: boolean): RecordWaits | null {
  const [was, setWas] = useState<Waited | null>(null);
  const says = now?.state === "reading" ? now.says : READING_RECORD;
  if (now && (was?.key !== key || was.name !== now.name || was.says !== says)) setWas({ key, name: now.name, says });
  if (now) return now;
  return unread && was?.key === key ? { name: was.name, state: "reading", says: was.says } : null;
}

/** What a place shows, under the app's line when it has one. */
export const Noted = ({ note, above, children }: { note: PlaceNote | undefined; above?: ReactNode; children: ReactNode }) =>
  note || above ? (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3">
      <div className="grid gap-3">
        {above}
        {note ? <NoteLine note={note} /> : null}
      </div>
      {children}
    </div>
  ) : (
    children
  );
export const NoteLine = ({ note }: { note: PlaceNote }) => (
  <p data-place-note="" className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-sm border wx-still-edge px-3 py-2 text-sm">
    <span className="min-w-0">
      <Sentences words={note.says} />
    </span>
    {note.press ? <Button onClick={note.press.go}>{note.press.label}</Button> : null}
  </p>
);
/**
 * Step 2.17: a record's page while the app reads what the record is in, or could not. It has the form of the record's own page: the way
 * back, the name, and then the app's words. The way back stays where it is when the record comes. The name moves down a line if the
 * record has steps over it, which no one knows before it is read.
 */
export function WaitingRecord({ waits, away }: { waits: RecordWaits; away: WayBack }) {
  const titleId = useId();
  return (
    <article data-frame-layout="record" data-record-waits="" aria-labelledby={titleId} className="grid content-start justify-items-start gap-3">
      <header className="grid min-w-0 gap-1">
        <AwayButton away={away} />
        <h1 id={titleId} className="m-0 font-display text-xl font-label wrap-anywhere">
          {waits.name}
        </h1>
      </header>
      <WaitsLine waits={waits} />
    </article>
  );
}
export const WaitsLine = ({ waits }: { waits: PlaceWaits | null }) =>
  waits && (
    <div data-place-waits={waits.state} role={waits.state === "unread" ? "alert" : "status"} className="grid content-start justify-items-start gap-2">
      <p className="m-0 text-text-2">
        <Sentences words={waits.says} />
      </p>
      {waits.press ? <Button onClick={waits.press.go}>{waits.press.label}</Button> : null}
    </div>
  );
