import { type Opens, opensRecord, type Ref } from "@wxbase/contracts";

// What on the page names a record: a row, a mention, a crumb, a record's name. Row S23: right click on one offers what
// already exists for that record. Each element is marked as it is drawn, and forgotten with it.

const named = new WeakMap<Element, Ref>();

/** Marks an element as naming a record. Give it as the element's ref. */
export const opensRef = (r: Ref) => (el: Element | null) => {
  if (el) named.set(el, r);
};

/** The record an element names, from it or the nearest element around it that names one. */
export function recordAt(el: Element | null): { el: HTMLElement; ref: Ref } | null {
  for (let n = el; n; n = n.parentElement) {
    const ref = named.get(n);
    if (ref && n instanceof HTMLElement) return { el: n, ref };
  }
  return null;
}

/**
 * Step 1.59, Lines' door 21: the record an event was aimed at, from its path. In a Canvas the event's target is the
 * Canvas's host, since a shadow root hides what is inside it, so the path is read from the element pressed outward,
 * through the shadow root, as `aimedAt` reads it. The nearest element that names a record wins, as in `recordAt`.
 * Give it `e.composedPath()`, read while the event is still being sent: after that the path is empty.
 */
export function recordOn(path: readonly EventTarget[]): { el: HTMLElement; ref: Ref } | null {
  for (const n of path) {
    // Only an element is ever marked, by `opensRef`, so a marked step of the path is an element.
    const ref = named.get(n as Element);
    if (ref) return { el: n as HTMLElement, ref };
  }
  return null;
}
/** What a row opens, as a key: the record's, or the address. */
export const opensKey = (o: Opens): string => (opensRecord(o) ? `${o.app}/${o.type}/${o.id}` : "page" in o ? o.page : o.address);
