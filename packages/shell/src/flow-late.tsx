import { type ComponentProps, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { FlowPlace as Drawn } from "./flow";
import { atRest, latePart } from "./late";
import { NotRead } from "./not-read";

// Step 2.56: what draws a Flow comes after the page's start, by Nate's pick on phone-room. An app with no Flow never asks for it. One with a
// Flow asks once its page is up and at rest, or sooner, when a pointer or the focus is on the Flow's own place, or when a person opens it.

export const flowPart = latePart(() => import("./flow"));

/** Asks for it once the page is up, in an app that has a Flow. One that failed waits for a person, so Try again never goes from under a finger. */
export function useFlowSoon(up: boolean) {
  useEffect(() => (up ? atRest(() => (flowPart.now().failed ? undefined : flowPart.get())) : undefined), [up]);
}

/** The Flow's place. Until its part is here it is the same frame with the words the Flow itself says while it reads, so nothing jumps. */
export function FlowPlace(p: ComponentProps<typeof Drawn>) {
  const late = useSyncExternalStore(flowPart.watch, flowPart.now, flowPart.now);
  const [tries, setTries] = useState(0);
  // Before the paint, so one that failed quietly while the page was at rest is asked for again and not said.
  useLayoutEffect(() => flowPart.get(), []);
  if (late.part) return <late.part.FlowPlace {...p} />;
  const again = () => {
    setTries(tries + 1);
    flowPart.get();
  };
  return (
    <div data-frame-layout="flow" data-flow-late={late.failed ? "failed" : "coming"}>
      {!late.failed ? (
        <p className="m-0 text-text-2">Reading where everything stands.</p>
      ) : tries ? (
        // An app that was updated meanwhile no longer has this page's own part, and a browser may keep a no. A fresh page has neither.
        <NotRead says={`${p.name} still could not be shown. A reload gets a fresh page.`} again={() => window.location.reload()} press="Reload the page" />
      ) : (
        <NotRead says={`${p.name} could not be shown. A piece of the page did not load.`} again={again} />
      )}
    </div>
  );
}
