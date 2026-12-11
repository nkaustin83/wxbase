// Step 1.48, row S14: the door a check plants a failure through, for the mount's kit of checks. It was the lab's own,
// step 1.45. Now every app wires the same one, so the kit's checks run against any mount. ?break=stage, pane, float,
// dock, or surface, or several with commas, makes a small part in that region throw while it draws. It keeps throwing
// until that region's Try again is pressed, so a check sees the region stop, sees the rest of the page work, and then
// sees Try again draw it fresh. An app wires it only where it runs its checks, never where people use it.
import type { ReactNode } from "react";
import { type Region, regions } from "./stopped";

const failing = new Set<Region>();
let listening = false;

function Plant({ region }: { region: Region }) {
  if (failing.has(region)) throw new Error(`A failure planted in the ${region}, for row S14's check.`);
  return null;
}

/**
 * What an app hands the mount's `plant`, read from the page's address: a planted part in each region named in ?break=,
 * or nothing when the address names none.
 */
export function plantFromUrl(search: string = window.location.search): ((region: Region) => ReactNode) | undefined {
  for (const r of (new URLSearchParams(search).get("break") ?? "").split(",")) {
    const region = regions.find((x) => x === r);
    if (region) failing.add(region);
  }
  if (!failing.size) return undefined;
  // Try again mends the region it is in. Heard on the way down, before the button's own press draws the region again.
  if (!listening) {
    listening = true;
    window.addEventListener(
      "click",
      (e) => {
        const again = e.target instanceof Element ? e.target.closest("[data-stopped-again]") : null;
        const region = again?.closest("[data-stopped]")?.getAttribute("data-stopped");
        for (const r of regions) if (r === region) failing.delete(r);
      },
      true,
    );
  }
  return (region: Region) => <Plant region={region} />;
}
