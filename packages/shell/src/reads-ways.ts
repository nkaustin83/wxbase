import { type Section, type Sentence, textOf } from "@wxbase/contracts";

// Step 2.49, row L1: Basic or Detail. Nate's pick on words-switch, Dec 29, "On the words themselves", with his note: "Basic and Detail.
// Not plain and full. No need to say words. just Basic for plain words and Detail for full words." The app writes both, and the base never
// writes one from the other. How it is drawn is in reads.tsx.

export type Reads = "basic" | "detail";
export const readsWays: readonly Reads[] = ["basic", "detail"];
export const readsNames: Record<Reads, string> = { basic: "Basic", detail: "Detail" };

type Way = Sentence | undefined;
/** What is said to a person who reads this way. Where the app gave one of the two, it is that one. */
export const readAs = <B extends Way, D extends Way>(way: Reads, basic: B, detail: D): B | NonNullable<D> => (detail !== undefined && (way === "detail" || basic === undefined) ? (detail as NonNullable<D>) : basic);
/** Whether it is said two ways, so there is something to pick. The same words twice are one way. */
export const saidTwoWays = (basic: Way, detail: Way): boolean => basic !== undefined && detail !== undefined && textOf(basic) !== textOf(detail);
/** Whether anything in a section is. */
export const sectionTwoWays = (s: Section): boolean => saidTwoWays(s.text, s.detail) || s.rows.some((r) => saidTwoWays(r.value, r.detail));
