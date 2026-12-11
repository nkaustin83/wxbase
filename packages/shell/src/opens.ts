import type { Ref } from "@wxbase/contracts";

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
