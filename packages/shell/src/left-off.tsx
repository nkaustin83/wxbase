// Step 2.24, rows S8, S20 and S27: pick up where you left off, in a new tab and on another device. Nate's picks, Dec 26: "Open clean,
// and offer it" and "The last place, and the last 20". The page keeps where the person is, offers the last place in one line that they
// may close, and lists the last places in Find. Nothing moves by itself.
import { Button } from "@wxbase/ui";
import { useEffect, useRef, useState } from "react";
import { useNow } from "./ago";
import type { FindLast } from "./find-door";
import { deviceMark } from "./kept-book";
import type { AppStore } from "./kept-keys";
import { type Follow, useKept } from "./kept-state";
import { onPhone } from "./phone";
import { atStart, type Place } from "./places";
import { useSeenHere } from "./seen-here";
import type { KeyStore } from "./settings";
import { closedMark, isWork, type LastPlace, lastPlaces, lastWordsOf, namesPlace, offerRest, toOffer, type Visited, visitKey, visitsKey, visitsStore, withVisit } from "./visits";

/** Where a person is, as it is kept: the place, its name now, and what stands open beside it. */
export type Spot = Omit<Visited, "at">;
/** A place as it is kept. Null while its name is not known, or when it is a page of Settings, which is no work to come back to. */
export function spotOf(p: Place, name: string | null, beside: { project?: string | undefined; run: string | null; work: boolean }): Spot | null {
  if (!name || !isWork(p)) return null;
  return {
    name,
    layout: p.layout,
    ...(p.of ? { of: { app: p.of.app, type: p.of.type, id: p.of.id } } : {}),
    ...(p.set ? { set: p.set } : {}),
    ...(p.open?.length ? { open: p.open } : {}),
    ...(beside.project === undefined ? {} : { project: beside.project }),
    ...(beside.run ? { run: beside.run } : {}),
    ...(beside.work ? { work: true as const } : {}),
  };
}

const closedKey = (user: string) => `wx.offer-closed.${user}`;
/** What a person does on a page. After the first of these, nothing is put in above what they look at. */
const ACTS = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
/** A key that the browser or the machine takes, as in Ctrl and Tab to the next tab. It does nothing on the page. */
const notForPage = (e: Event) => e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.altKey || ["Control", "Shift", "Alt", "Meta"].includes(e.key));

type LeftOffOptions = {
  local: AppStore;
  /** The tab's own store. */
  tab: KeyStore;
  user: string;
  follow: Follow | undefined;
  spot: Spot | null;
  here: Place & { project?: string | undefined };
  /** Whether this page can open it. One in a project the person no longer has is not offered. */
  may: (p: Visited) => boolean;
  /** What the app has, so an address is read as the base wrote it. */
  has: { pages: boolean; lists: boolean };
};
export type LeftOff = { /** Step 2.52: when they were last on the Flow that is up, in milliseconds. */ seen: number | null; offer: LastPlace | null; close: () => void; last: readonly LastPlace[]; on: { device: string; phone: boolean } };

/**
 * Keeps where this person is, and says where they were last. A tab opened clean writes nothing until they do something, so a new tab
 * does not hide the place it offers. The offer is made only there, and it is gone once they go anywhere.
 */
export function useLeftOff({ local, tab, user, follow, spot, here, may, has }: LeftOffOptions): LeftOff {
  const [kept] = useState(() => {
    const s = visitsStore(local);
    return { key: visitsKey(user), read: () => s.read(user), write: (v: ReturnType<typeof s.read>) => s.write(user, v), follow };
  });
  const [visits, setVisits] = useKept(local, kept);
  const [device] = useState(() => deviceMark(local));
  const [phone] = useState(onPhone);
  const [opened] = useState(() => Date.now());
  const [clean] = useState(() => atStart() && !namesPlace(new URL(window.location.href), has));
  const at = visitKey(here);
  const [first] = useState(at);
  const [moved, setMoved] = useState(!clean);
  if (!moved && at !== first) setMoved(true);
  const [write] = useState(() => (words: string) => {
    setVisits((all) => withVisit(all, device, phone, { ...(JSON.parse(words) as Spot), at: new Date().toISOString() }));
  });
  // Before the visit below is written, since that one takes the place of the last.
  const seen = useSeenHere({ key: here.layout === "flow" ? at : null, visits, read: kept.read, change: setVisits, device, tab, user });
  const words = spot ? JSON.stringify(spot) : null;
  useEffect(() => {
    if (moved && words) write(words);
  }, [moved, words, write]);

  // Put away, the page says once more that they were here, if they did anything since. The time in the offer is that one.
  // While the offer stands, they have not said what they want of it, so the next tab offers it too.
  const latest = useRef({ words, offers: false });
  const [acted, setActed] = useState(false);
  useEffect(() => {
    let since = false;
    const act = (e: Event) => {
      if (notForPage(e)) return;
      since = true;
      setActed(true);
    };
    const away = (e: Event) => {
      if (!since || (e.type !== "pagehide" && document.visibilityState === "visible") || !latest.current.words || latest.current.offers) return;
      since = false;
      write(latest.current.words);
    };
    for (const t of ACTS) window.addEventListener(t, act, { capture: true, passive: true });
    // Before the rounds with the server hear of it, so this goes with them.
    document.addEventListener("visibilitychange", away, true);
    window.addEventListener("pagehide", away, true);
    return () => {
      for (const t of ACTS) window.removeEventListener(t, act, true);
      document.removeEventListener("visibilitychange", away, true);
      window.removeEventListener("pagehide", away, true);
    };
  }, [write]);

  const [closed, setClosed] = useState(() => local.getItem(closedKey(user)));
  const found = clean && !moved ? toOffer(visits, here, closed, opened, may) : null;
  const [offered, setOffered] = useState(found);
  // One that comes from another device a moment after the page may still be put in. Once they do anything, what stands there stays.
  if (!acted && (found ? closedMark(found) : null) !== (offered ? closedMark(offered) : null)) setOffered(found);
  const last = lastPlaces(visits, opened, undefined, (p) => may(p) && visitKey(p) !== at);
  const stands = offered && !moved && closedMark(offered) !== closed && last.some((p) => visitKey(p) === visitKey(offered));
  const offers = !!stands;
  useEffect(() => {
    latest.current = { words, offers };
  });
  return {
    seen,
    offer: stands ? offered : null,
    close() {
      if (!offered) return;
      setClosed(closedMark(offered));
      try {
        local.setItem(closedKey(user), closedMark(offered));
      } catch {
        // No room on the device. It is put away in this tab.
      }
    },
    last,
    on: { device, phone },
  };
}

/** The last places, as Find lists them. */
export const lastInFind = (left: Pick<LeftOff, "last" | "on">, projectName: (p: Visited) => string | null): FindLast[] =>
  left.last.map((p) => ({ id: visitKey(p), label: p.name, says: (now) => lastWordsOf(p, left.on, now, projectName(p)) }));

export type OfferProps = { place: LastPlace; on: LeftOff["on"]; project: string | null; onGo: () => void; onClose: () => void };
/** One line over the Brief that offers the last place. It is not a card, and it is counted nowhere: nothing waits on the person here. */
export function Offer({ place, on, project, onGo, onClose }: OfferProps) {
  const now = useNow();
  const rest = offerRest(place, on, now, project);
  return (
    <div data-offer="" role="group" aria-label="Where you were last" className="flex min-w-0 items-center gap-x-2 rounded-sm border border-border px-3 py-1 text-sm">
      {/* The name stands out, so it is plain where it ends. */}
      <p className="m-0 min-w-0 flex-1 py-1 text-balance wrap-anywhere">
        {"You were on "}
        <b className="font-label">{place.name}</b>
        {rest}
      </p>
      <Button data-offer-go="" onClick={onGo} className="shrink-0 whitespace-nowrap">
        Go there
      </Button>
      <button type="button" data-offer-close="" aria-label="Close this line" title="Close this line" onClick={onClose} className="wx-btn grid size-6 shrink-0 place-items-center rounded-sm text-text-2 hover:text-text">
        ×
      </button>
    </div>
  );
}
