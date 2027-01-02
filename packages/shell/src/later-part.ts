import { useEffect } from "react";
import { atRest, latePart } from "./late";

export const laterPart = latePart(() => import("./later"));

/** Asks for it once the page is at rest, so it is here before a person opens what is in it. One that failed waits for that person. */
export function useLaterSoon() {
  useEffect(() => atRest(() => (laterPart.now().failed ? undefined : laterPart.get())), []);
}
