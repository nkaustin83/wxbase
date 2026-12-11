// Step 1.48: the mount's kit of checks, offered to an app, as docs/build/mount-shape.md promised. Planning, Dec 9, which
// Nate passed on: "Build the shared kit of checks the mount's page promises apps: the planted failure in each region, a
// draft that does not parse, a shape with no surface, and a kept value under an old key. Lines runs it against the
// workbench." This half needs no browser: the draft checks, in plain Node, for an app's own node --test. The regions and
// the kept key need a page: they are in @wxbase/kit/browser.
//
// No import here is relative, so plain Node loads this file as it is.
import { type DraftSurfaces, draftsMissing, fitDraft } from "@wxbase/shell/draft-fit";

/** What the draft checks need of a surface: its words for the shape, and its parser. A whole DraftSurface will do. */
export type KitDraftSurface = { what: string; parse(fields: unknown): { value: unknown } | { problem: string } };

export type DraftKit = {
  /** The app's draft surfaces, by shape, as it gives them to the mount's `drafts`. */
  drafts: Readonly<Record<string, KitDraftSurface>>;
  /** Every shape the app's plug may draft. */
  shapes: readonly string[];
  /** For each shape, at least one draft a model might send that must not fit it. */
  misfits: readonly { shape: string; fields: unknown }[];
};

/** One check: its name, with the ledger row it guards, and what it found wrong. None is a pass. */
export type KitResult = { name: string; problems: string[] };

const NO_SHAPE = "kit-shape-no-app-has";

/**
 * Row J10: what the mount does with an app's drafts, run with the app's own parsers. Each result names its check, and
 * a pass has no problems. The mount's own words are checked, so a change to them in the base shows up here too.
 */
export function draftKit(kit: DraftKit): KitResult[] {
  const drafts = kit.drafts as DraftSurfaces;
  const surfaces: KitResult = { name: "[J10] every shape the app's plug may draft has a surface", problems: [] };
  for (const s of draftsMissing(kit.shapes, drafts)) surfaces.problems.push(`The plug may draft a ${s}, and the app gives no surface for it.`);

  const misfit: KitResult = { name: "[J10] a draft that does not parse as its shape never reaches a surface, and is refused in plain words", problems: [] };
  for (const s of kit.shapes) if (!kit.misfits.some((m) => m.shape === s)) misfit.problems.push(`No draft that does not fit a ${s} is given to check.`);
  for (const m of kit.misfits) {
    if (!drafts[m.shape]) continue;
    const got = fitDraft({ shape: m.shape, fields: m.fields }, drafts, "the agent", true);
    if (!("says" in got)) misfit.problems.push(`A ${m.shape} that must not fit was taken: ${JSON.stringify(m.fields)}.`);
    else if (!/^The agent's draft did not fit .+: .+\. Nothing changed\.$/.test(got.says)) misfit.problems.push(`A ${m.shape} that does not fit is refused in words the mount does not use: ${got.says}`);
  }

  const shapeless: KitResult = { name: "[J10] a draft of a shape the app has no surface for never reaches one, and is refused in plain words", problems: [] };
  const none = fitDraft({ shape: NO_SHAPE, fields: {} }, drafts, "the agent", true);
  if (!("says" in none)) shapeless.problems.push("A draft of a shape with no surface was taken.");
  else if (none.says !== `This app has nowhere to show a draft of a ${NO_SHAPE}. Nothing changed.`) shapeless.problems.push(`It is refused in words the mount does not use: ${none.says}`);

  return [surfaces, misfit, shapeless];
}

/** Every problem the draft checks found, each after its check's name. Empty is a pass, for one assertion in a test. */
export const draftProblems = (kit: DraftKit): string[] => draftKit(kit).flatMap((r) => r.problems.map((p) => `${r.name}: ${p}`));
