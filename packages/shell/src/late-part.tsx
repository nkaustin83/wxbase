import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { LateNow, latePart } from "./late";
import { NotRead } from "./not-read";

// Steps 2.56 and 2.65: what a person sees while a part of the base that comes after the page's start is not here yet, or did not come. The
// Flow, one thing at a time and the list of keys all say it here.

type Part<T> = ReturnType<typeof latePart<T>>;
export type Late<T> = LateNow<T> & { tries: number; again: () => void };

/** Asks for it before the paint, so one that failed quietly while the page was at rest is asked for again and not said. `asks` false: it only listens. */
export function useLate<T>(part: Part<T>, asks = true): Late<T> {
  const now = useSyncExternalStore(part.watch, part.now, part.now);
  const [tries, setTries] = useState(0);
  useLayoutEffect(() => (asks ? part.get() : undefined), [part, asks]);
  const again = () => {
    setTries(tries + 1);
    part.get();
  };
  return { ...now, tries, again };
}

/** `coming` while it is on its way, `failed` when it did not come, and `still` when it was asked for again and did not come. */
export function LateWords<T>({ late, coming, failed, still }: { late: Late<T>; coming: string; failed: string; still: string }) {
  if (!late.failed) return <p className="m-0 text-text-2">{coming}</p>;
  // An app that was updated meanwhile no longer has this page's own part, and a browser may keep a no. A fresh page has neither.
  if (late.tries) return <NotRead says={still} again={() => window.location.reload()} press="Reload the page" />;
  return <NotRead says={failed} again={late.again} />;
}
