// Step 2.13, rows F5, S14 and J5. The Brief stays current. The app says that its feed or its glance changed, through the seam's
// own changed(), and the page reads that one again. What is on the screen stays until the new one is here, and stays if it
// cannot be read. calm.ts says which cards stay where they are.
import type { Asking, Feed, Glance, Pointer } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { listens } from "./listens";
import type { BriefMarks } from "./brief";
import { settledByFeed, unfiledAsDecisions } from "./brief-marks";
import { type Calm, holdOf, inSight, keepSpot, type Spot } from "./calm";
import type { Follow } from "./kept-state";

/** With no touch for this long, nobody is reading, so the cards take the app's own order. */
export const READS_FOR_MS = 5 * 60_000;
/** A read with no answer for this long is given up, so the next one can go. */
export const READ_GIVEN_UP_MS = 20_000;
/** How long after the last scroll a person has stopped. */
const STOPPED_MS = 150;

/**
 * Reads when it is told to, one at a time, so an old answer never lands on a newer one. What is said while one is out is one more
 * read after it, however many times it is said.
 */
export function reader<T>(read: () => Promise<T>, land: (got: T, calm: boolean) => void, failed: () => void) {
  let out = 0;
  let next: { calm: boolean } | null = null;
  let turn = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const go = (calm: boolean) => {
    if (out) {
      next = { calm: calm && (next?.calm ?? true) };
      return;
    }
    const mine = ++turn;
    out = mine;
    const over = (then: () => void) => {
      if (out !== mine) return;
      clearTimeout(timer);
      out = 0;
      then();
      const more = next;
      next = null;
      if (more) go(more.calm);
    };
    timer = setTimeout(() => over(failed), READ_GIVEN_UP_MS);
    read().then(
      (got) => over(() => land(got, calm)),
      () => over(failed),
    );
  };
  return {
    /** Reads now, or after the one that is out. Calm keeps the cards in view where they are. */
    now: go,
    stop() {
      clearTimeout(timer);
      out = -1;
    },
  };
}

/** The feed as it was last read, and the cards that stay where they are. */
export type FeedNow = { feed: Feed; calm: Calm | null };

/** Watches whether a person is there: a touch, a scroll that stops, and a page put away. */
function watchPerson(on: { stopped: () => void; left: () => void }) {
  let touched = Date.now();
  let stop: ReturnType<typeof setTimeout> | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const away = () => document.visibilityState !== "visible" || Date.now() - touched >= READS_FOR_MS;
  const wait = () => {
    idle = setTimeout(() => (away() ? on.left() : wait()), Math.max(1000, touched + READS_FOR_MS - Date.now()));
  };
  const touch = () => {
    // The first touch after a long time starts the wait again.
    if (Date.now() - touched >= READS_FOR_MS) {
      clearTimeout(idle);
      touched = Date.now();
      wait();
    }
    touched = Date.now();
  };
  const scroll = () => {
    touch();
    clearTimeout(stop);
    stop = setTimeout(on.stopped, STOPPED_MS);
  };
  const hide = () => (document.visibilityState === "visible" ? touch() : on.left());
  const by = { capture: true, passive: true } as const;
  const touches = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
  for (const t of touches) document.addEventListener(t, touch, by);
  document.addEventListener("scroll", scroll, by);
  document.addEventListener("visibilitychange", hide);
  wait();
  return {
    away,
    end() {
      clearTimeout(stop);
      clearTimeout(idle);
      for (const t of touches) document.removeEventListener(t, touch, by);
      document.removeEventListener("scroll", scroll, by);
      document.removeEventListener("visibilitychange", hide);
    },
  };
}

type Kept = { read: () => BriefMarks; follow?: Follow | undefined };
type Shows = {
  feed: (now: FeedNow) => void;
  figures: (now: Glance[]) => void;
  marks: (change: (now: BriefMarks) => BriefMarks) => void;
  feedFailed: () => void;
  glanceFailed: () => void;
};

/** Step 2.20: who hears that a list changed. `away` says that nobody is there to move a row under. */
export type HearsLists = { changed: (list: Pointer, away: () => boolean) => void; left: () => void };
/** Step 2.51: who hears that a Flow changed. */
export type HearsFlows = { changed: (flow: Pointer) => void };

/** The readers of the feed and of the glance, for one person in one project, until they end. */
function readers(engine: Pick<Seam, "feed" | "glance" | "changed">, asking: Asking, kept: Kept, show: Shows, lists: HearsLists, flows: HearsFlows) {
  let now: FeedNow | null = null;
  const put = (next: FeedNow) => {
    now = next;
    show.feed(next);
  };
  /** The feed on the screen, or a new one, with what is in view kept where it is. */
  const hold = (was: FeedNow, next: Feed, away: boolean) => {
    const marks = kept.read();
    put({ feed: next, calm: holdOf(inSight(away), unfiledAsDecisions(was.feed, marks.unfiled), was.calm, marks) });
  };
  const person = watchPerson({
    stopped: () => (now?.calm?.ids.length ? hold(now, now.feed, person.away()) : undefined),
    left: () => {
      if (now?.calm?.ids.length) hold(now, now.feed, true);
      lists.left();
    },
  });
  const feed = reader(
    () => {
      const askedWith = kept.read();
      return engine.feed(asking).then((f) => ({ f, askedWith }));
    },
    ({ f, askedWith }, calm) => {
      if (now && calm) hold(now, f, person.away());
      else put({ feed: f, calm: null });
      // A mark for a card the app no longer sends goes once its feed is here, and not before. From step 1.76, a card marked Done
      // that asks something new comes back open.
      show.marks((m) => settledByFeed(m, f, new Date().toISOString(), askedWith));
    },
    show.feedFailed,
  );
  const glance = reader(() => engine.glance(asking), show.figures, show.glanceFailed);
  const ends = [
    listens("what changed", () => engine.changed(asking, (what) => (typeof what !== "object" ? (what === "feed" ? feed : glance).now(true) : "list" in what ? lists.changed(what.list, person.away) : flows.changed(what.flow)))),
    // Step 2.12: marks that came from another device may be of a feed newer than the one here. A feed asked for before this device
    // held a mark does not count against it.
    kept.follow?.listen(() => feed.now(true)),
  ];
  return {
    feed: () => feed.now(false),
    glance: () => glance.now(false),
    /** The cards take the app's own order. */
    drop: () => (now?.calm ? put({ feed: now.feed, calm: null }) : undefined),
    end() {
      for (const stop of ends) stop?.();
      person.end();
      feed.stop();
      glance.stop();
    },
  };
}

/** What the Brief and the glance show, read again when the app says it changed. The page itself asks for the figures: `ask.count`. */
export function useStaysCurrent(engine: Pick<Seam, "feed" | "glance" | "changed">, asking: Asking, kept: Kept, setMarks: Shows["marks"], lists: HearsLists, flows: HearsFlows) {
  const [feed, setFeed] = useState<FeedNow | null>(null);
  const [feedFailed, setFeedFailed] = useState(false);
  const [figures, setFigures] = useState<Glance[] | null>(null);
  const [glanceFailed, setGlanceFailed] = useState(false);
  const run = useRef<ReturnType<typeof readers> | null>(null);
  /** Where a person was before figures that came again, since those may take a line more, or a line less, over the Brief. */
  const spot = useRef<Spot | null>(null);
  useEffect(() => {
    let first = true;
    const r = readers(engine, asking, kept, {
      feed: setFeed,
      figures: (now) => {
        spot.current = first ? null : inSight().spot;
        first = false;
        setFigures(now);
        setGlanceFailed(false);
      },
      marks: setMarks,
      feedFailed: () => setFeedFailed(true),
      glanceFailed: () => setGlanceFailed(true),
    }, lists, flows);
    run.current = r;
    r.feed();
    return r.end;
  }, [engine, asking, kept, setMarks, lists, flows]);
  useLayoutEffect(() => {
    keepSpot(spot.current);
    spot.current = null;
  }, [figures]);
  const [ask] = useState(() => ({
    feed: () => {
      setFeedFailed(false);
      run.current?.feed();
    },
    glance: () => {
      setGlanceFailed(false);
      run.current?.glance();
    },
    /** Counts the figures again, with no word on the screen. */
    count: () => run.current?.glance(),
    drop: () => run.current?.drop(),
  }));
  return { feed, feedFailed, figures, glanceFailed, ask };
}
