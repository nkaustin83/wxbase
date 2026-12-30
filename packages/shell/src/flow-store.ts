import { type Asking, Flow, type Pointer } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";
import { listKey, REST_MS } from "./list-rows";

// Step 2.51, rows S14 and J4: a Flow as the page holds it. One read brings every item with its past, so a play back asks nothing more. When
// the app says the Flow changed it is read again, and what is on the screen stays until the new one is here, and stays if it cannot be read.
// These are all of its rules, with no React in them. flow.tsx draws it.

/** A read with no answer for this long is given up. */
const GIVEN_UP_MS = 20_000;

export type FlowNow = {
  /** The Flow this is about, so a place never shows another one's items. */
  of: string;
  flow: Flow | null;
  /** The first read of this Flow failed, so nothing is here. */
  failed: boolean;
  /** A read further back is out, or it failed. What is on the screen is as far back as the one before. */
  further: "none" | "reading" | "failed";
};
export const NO_FLOW: FlowNow = { of: "", flow: null, failed: false, further: "none" };

export function flowStore(engine: Pick<Seam, "flow">, asking: Asking) {
  let now = NO_FLOW;
  let of: Pointer | null = null;
  /** How far back the person asked to look, for each read after it too. */
  let from: string | undefined;
  /** The read that is out. A newer one ends it, so an old answer never lands on a newer one. */
  let out: AbortController | null = null;
  /** The app said it changed while a read was out, or while the Flow rests. */
  let again = false;
  let rest: ReturnType<typeof setTimeout> | undefined;
  const heard = new Set<() => void>();
  const put = (next: Partial<FlowNow>) => {
    now = { ...now, ...next };
    for (const f of heard) f();
  };
  const wake = () => {
    clearTimeout(rest);
    rest = undefined;
    again = false;
  };
  const ask = async (flow: Pointer, back: string | undefined, own: AbortController): Promise<Flow> => {
    if (!engine.flow) throw new Error("This app has no Flow.");
    const t = setTimeout(() => own.abort(), GIVEN_UP_MS);
    try {
      const over = new Promise<never>((_, no) => own.signal.addEventListener("abort", () => no(new Error("The Flow did not answer in time.")), { once: true }));
      return Flow.parse(await Promise.race([engine.flow(asking, { flow, ...(back ? { from: back } : {}) }, own.signal), over]));
    } finally {
      clearTimeout(t);
    }
  };
  const read = (back: string | undefined, failed: () => void, rests: boolean): Promise<void> => {
    if (!of) return Promise.resolve();
    out?.abort();
    const own = new AbortController();
    out = own;
    const over = (then: () => void) => {
      if (out !== own) return;
      out = null;
      then();
      if (rests) rest = setTimeout(onward, REST_MS);
      else onward();
    };
    return ask(of, back, own).then(
      (flow) =>
        over(() => {
          from = back;
          put({ flow, failed: false, further: "none" });
        }),
      () => over(failed),
    );
  };
  /** Reads for what was said meanwhile, once. */
  const onward = () => {
    rest = undefined;
    if (!again || !now.flow) return;
    again = false;
    reread();
  };
  // What is on the screen stays when this one fails. The next change reads again.
  const reread = () => void read(from, () => undefined, true);

  return {
    now: () => now,
    watch(f: () => void) {
      heard.add(f);
      return () => void heard.delete(f);
    },
    show(flow: Pointer) {
      const key = listKey(flow);
      if (now.of === key && of) return;
      of = flow;
      from = undefined;
      wake();
      put({ ...NO_FLOW, of: key });
      void read(undefined, () => put({ failed: true }), false);
    },
    hide() {
      out?.abort();
      out = null;
      wake();
      of = null;
      put(NO_FLOW);
    },
    /** Asks again after the first read failed. */
    retry() {
      put({ failed: false });
      void read(undefined, () => put({ failed: true }), false);
    },
    /** Reads it once more from a time before the one it reaches back to. It ends when that is here, or could not be read. */
    further(back: string): Promise<void> {
      put({ further: "reading" });
      return read(back, () => put({ further: "failed" }), false);
    },
    /** The app says a Flow changed. */
    changed(what: Pointer) {
      if (!of || listKey(what) !== now.of) return;
      if (out || rest !== undefined) again = true;
      else reread();
    },
  };
}
export type FlowStore = ReturnType<typeof flowStore>;
