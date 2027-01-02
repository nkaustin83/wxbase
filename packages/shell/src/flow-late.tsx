import { type ComponentProps, useEffect } from "react";
import type { FlowPlace as Drawn } from "./flow";
import { atRest, latePart } from "./late";
import { LateWords, useLate } from "./late-part";

// Step 2.56: what draws a Flow comes after the page's start, by Nate's pick on phone-room. An app with no Flow never asks for it. One with a
// Flow asks once its page is up and at rest, or sooner, when a pointer or the focus is on the Flow's own place, or when a person opens it.

export const flowPart = latePart(() => import("./flow"));

/** Asks for it once the page is up, in an app that has a Flow. One that failed waits for a person, so Try again never goes from under a finger. */
export function useFlowSoon(up: boolean) {
  useEffect(() => (up ? atRest(() => (flowPart.now().failed ? undefined : flowPart.get())) : undefined), [up]);
}

/** The Flow's place. Until its part is here it is the same frame with the words the Flow itself says while it reads, so nothing jumps. */
export function FlowPlace(p: ComponentProps<typeof Drawn>) {
  const late = useLate(flowPart);
  if (late.part) return <late.part.FlowPlace {...p} />;
  return (
    <div data-frame-layout="flow" data-flow-late={late.failed ? "failed" : "coming"}>
      <LateWords late={late} coming="Reading where everything stands." failed={`${p.name} could not be shown. A piece of the page did not load.`} still={`${p.name} still could not be shown. A reload gets a fresh page.`} />
    </div>
  );
}
