import { type ReactNode, useEffect, useLayoutEffect } from "react";
import { atRest, latePart } from "./late";
import { LateWords, useLate } from "./late-part";
import type { OneByOneProps } from "./one-by-one";

// Step 2.65: what draws one thing at a time comes after the page's start, as a Flow does, by Nate's pick on phone-room, Dec 29. An app that
// does not offer it never asks for it. With it on, it is asked for as the page starts, beside the app's own first answers.

export const onePart = latePart(() => import("./one-by-one"));

/** Asks for it at once where it is what the person sees first, and once the page is up and at rest where it is only offered. */
export function useOneSoon(offered: boolean, on: boolean, up: boolean) {
  useLayoutEffect(() => (on ? onePart.get() : undefined), [on]);
  useEffect(() => (offered && up && !on ? atRest(() => (onePart.now().failed ? undefined : onePart.get())) : undefined), [offered, on, up]);
}

/** One thing at a time. When its part does not come, the page of cards stands in for it, under a line that says so: nothing that waits is hidden. */
export function OneAtATime({ children, ...one }: OneByOneProps & { children: ReactNode }) {
  const late = useLate(onePart);
  // The cards come onto the page late here, so the list beside them looks again. They go and come back as new ones when it is asked for again.
  const { shows } = one;
  const { failed } = late;
  useEffect(() => {
    if (!failed) return;
    shows("");
    return () => shows(null);
  }, [failed, shows]);
  if (late.part) return <late.part.OneByOne {...one} />;
  return (
    <>
      <div data-one-late={late.failed ? "failed" : "coming"}>
        <LateWords late={late} coming="Reading what needs you." failed="One at a time could not be shown. A piece of the page did not load. Here are all the cards." still="One at a time still could not be shown. A reload gets a fresh page." />
      </div>
      {late.failed ? children : null}
    </>
  );
}
