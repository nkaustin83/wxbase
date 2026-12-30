import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useState } from "react";

// Step 2.50, row A1. An app where nothing can answer an ask yet: no agent is plugged in, and it reads no ask of its own. Nate's pick on
// ask-no-agent, Dec 29: "All of them stay, and each says so when pressed". So one fact, given by the mount, tells every door to an ask:
// Ask on a card, Something else on an unsure one, Ask in the box, the mic, the key to talk with its choice in Settings, and Find's own row.
// Step 2.55: and the agent's name after @, by what Nate saw at stop S2: "When you @WX agent in a channel, the agent responds. Is that
// supposed to happen without an agent?" The base's own check holds a list of every word in the shell that names an agent or an ask, with
// what it does here, and fails on a new one that is not in it.

export const NO_ONE = "No agent to ask yet";

/** `start`: where its words begin, which in a wide button is far from its edge. `over`: right under it is a box a person types in. */
type Told = { at: Element; box: DOMRect; start: number; over: boolean };
/** Given where there is no agent. `tell` says so at what was pressed. `reads`: the app's own reader still takes an ask that names an action. */
export type NoOne = { tell: (at: Element) => void; told: Told | null; reads: boolean };
const NoOneContext = createContext<NoOne | null>(null);
/** Null where an agent is there. A channel goes by this: its answer is the agent's, and no reader can give it. */
export const useNoAgent = (): NoOne | null => use(NoOneContext);
/** Null where something can answer an ask, which is each app with an agent, or with a reader of its own. */
export function useNoOne(): NoOne | null {
  const no = use(NoOneContext);
  return no?.reads ? null : no;
}
/** A form's own button, where what its words came to is said. */
export const submitOf = (form: HTMLFormElement | null | undefined): Element => form?.querySelector('button[type="submit"]') ?? document.body;

/** Over the page, a modal box is all there is. What is pressed in one is answered in it. */
const MODAL = "dialog";
/** A press this close to the bottom is answered above it, and any other below. */
const NEAR = 64;
const GAP = 4;
const EDGE = 8;

/**
 * The words, beside what was pressed. The box is there from the start, with nothing in it, so a screen reader hears the words come.
 * `modal`: the one inside a modal box, which answers only for what is in it.
 */
export function NoOneSays({ modal = false }: { modal?: boolean }) {
  const told = useNoAgent()?.told ?? null;
  const here = told && (told.at.closest(MODAL) !== null) === modal ? told : null;
  const up = here !== null && window.innerHeight - here.box.bottom < NEAR;
  // A name in the list after @ stands right over the box with the words in it. Said in the name's own row, it covers none of them.
  const place = here?.over
    ? { right: Math.max(EDGE, window.innerWidth - here.box.right + GAP), top: here.box.top }
    : here ? {
        ...(here.box.left > window.innerWidth / 2 ? { right: Math.max(EDGE, window.innerWidth - here.box.right) } : { left: `max(${EDGE}px, ${here.box.left}px, calc(${here.start}px - var(--wx-space-3) - var(--wx-line)))` }),
        ...(up ? { bottom: window.innerHeight - here.box.top + GAP } : { top: here.box.bottom + GAP }),
      }
    : undefined;
  return (
    <div role="status" data-no-one="" style={place} className="pointer-events-none fixed z-60">
      {here ? <p className="m-0 rounded-sm border border-border-2 bg-surface px-3 py-1 text-sm whitespace-nowrap text-text shadow-lifted">{NO_ONE}</p> : null}
    </div>
  );
}

/** Where it is now, or null once it is off the screen or gone from the page. */
function toldAt(at: Element): Told | null {
  const box = at.getBoundingClientRect();
  if (!at.isConnected || box.bottom <= 0 || box.top >= window.innerHeight) return null;
  const words = document.createRange();
  words.selectNodeContents(at);
  const start = at.textContent?.trim() ? words.getBoundingClientRect().left : box.left;
  const over = at.getAttribute("role") === "option" && document.elementsFromPoint(start, box.bottom + NEAR / 2).some((el) => el.matches("textarea, input"));
  return { at, box, start, over };
}

/** Around the shell. With `none`, there is no agent, and each door to one says so. It goes at the next press or key, and moves with what was pressed in a scroll. */
export function NoOneHere({ none, reads, children }: { none: boolean; reads: boolean; children: ReactNode }) {
  const [told, setTold] = useState<Told | null>(null);
  const tell = useCallback((at: Element) => setTold(toldAt(at)), []);
  const value = useMemo(() => (none ? { tell, told, reads } : null), [none, reads, tell, told]);
  useEffect(() => {
    if (!told) return undefined;
    const go = () => setTold(null);
    const key = (e: KeyboardEvent) => (e.repeat ? undefined : go());
    const scroll = (e: Event) => (e.target instanceof Node && e.target.contains(told.at) ? setTold(toldAt(told.at)) : undefined);
    // At the window, on the way down: before what is pressed next hears it, so pressing the same thing again says it again.
    window.addEventListener("pointerdown", go, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", go);
    return () => {
      window.removeEventListener("pointerdown", go, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", go);
    };
  }, [told]);
  return (
    <NoOneContext value={value}>
      {children}
      {none ? <NoOneSays /> : null}
    </NoOneContext>
  );
}
