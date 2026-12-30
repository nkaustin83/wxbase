// Step 2.56, by Nate's pick on phone-room, Dec 29: "Load a Flow when a person first opens one". A part of the base that comes after the
// page's start. It is asked for once, it is kept for every place that shows it, and one that did not come can be asked for again. These are
// all of its rules, with no React in them.

export type LateNow<T> = { part: T | null; coming: boolean; failed: boolean };

/** The file a browser says it could not bring, when it is this app's own. */
export function fileIn(fault: unknown, origin: string): string | null {
  const at = /https?:\/\/[^\s"']+?\.m?js\b/.exec(String(fault))?.[0];
  return at?.startsWith(`${origin}/`) ? at : null;
}
const bring = (at: string): Promise<unknown> => import(/* @vite-ignore */ /* webpackIgnore: true */ /* turbopackIgnore: true */ at);

/**
 * `load` is written as () => import("./file") where it is used, since a bundler cuts a part out by those words. Asking for one that is here,
 * or on its way, does nothing, so a pointer, a press and a page at rest may all ask.
 *
 * A browser may keep a no: Chromium 149 does, and asked again it asks nobody. Its fault names the file. So when a second ask fails too, the
 * file is asked for under another address, which it has never been told no about. A browser that asks again by itself never comes to that.
 */
export function latePart<T>(load: () => Promise<T>, under = bring, origin = () => window.location.origin) {
  let failed = 0;
  const ask = () =>
    failed
      ? load().catch((fault: unknown) => {
          const at = fileIn(fault, origin());
          if (!at) throw fault;
          return under(`${at}?again=${failed}`) as Promise<T>;
        })
      : load();
  let now: LateNow<T> = { part: null, coming: false, failed: false };
  const heard = new Set<() => void>();
  const put = (next: LateNow<T>) => {
    now = next;
    for (const f of heard) f();
  };
  return {
    now: () => now,
    watch(f: () => void) {
      heard.add(f);
      return () => void heard.delete(f);
    },
    get() {
      if (now.part || now.coming) return;
      put({ part: null, coming: true, failed: false });
      ask().then(
        (part) => put({ part, coming: false, failed: false }),
        () => {
          failed++;
          put({ part: null, coming: false, failed: true });
        },
      );
    },
  };
}

/** Calls once the page has loaded and the browser rests. Safari has no word for rest, so there it is a moment after. */
export function atRest(call: () => void): () => void {
  let stop: () => void = () => undefined;
  const rest = () => {
    if (window.requestIdleCallback) {
      const n = window.requestIdleCallback(call, { timeout: 3000 });
      stop = () => window.cancelIdleCallback(n);
    } else {
      const n = setTimeout(call, 300);
      stop = () => clearTimeout(n);
    }
  };
  if (document.readyState === "complete") rest();
  else {
    window.addEventListener("load", rest, { once: true });
    stop = () => window.removeEventListener("load", rest);
  }
  return () => stop();
}
