// Step 2.65, rows J4 and S7b: Undo where a person pressed. An act comes back with its run, and what takes a run back is its line in the
// history. So the line is looked up when Undo is pressed, and not before: most acts are never taken back.
import type { Act, Asking, Result, Sentence } from "@wxbase/contracts";
import { around } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";

export type TakenBack = { back: { run: string; act: Act | undefined; result: Result }[]; why: Sentence | null };

/** Takes back these runs, the last one first, and stops at the first that can't be. What was taken back before it stays so, and is told. */
export async function takeBack(engine: Pick<Seam, "history" | "undo">, asking: Asking, runs: readonly string[]): Promise<TakenBack> {
  const trail = await engine.history(asking);
  const back: TakenBack["back"] = [];
  for (const run of [...runs].reverse()) {
    const line = trail.findLast((h) => h.run === run && h.act && h.takeBack.way === "undo");
    if (!line) return { back, why: "It could not be undone from here. The app's history has no line for it with Undo." };
    const o = await engine.undo(asking, line.id);
    if (o.outcome === "refused") return { back, why: around("It could not be undone. ", o.why) };
    if (o.outcome === "asks") return { back, why: around("It asks first: ", o.proposal.says, ". It is in the history, in the work.") };
    back.push({ run, act: line.act, result: o.result });
  }
  return { back, why: null };
}
