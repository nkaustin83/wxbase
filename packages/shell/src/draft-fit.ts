// Step 1.47, row J10: a draft's types and the mount's words for it. Step 1.48: no import here runs, so plain Node loads
// this file as it is, as the mount's kit of checks does in an app's own node --test.
import type { Pointer, PortDraft } from "@wxbase/contracts";
import type { ReactNode } from "react";
import type { KeyStore } from "./settings";

/**
 * Step 1.47, row J10: a draft. Nate's pick on wx-draft, Dec 8: "A draft is its own kind of turn, handed to the app's
 * surface". A model drafts, a person signs, and nothing generated runs. A draft is words on a surface that change nothing
 * until the person accepts them, and every field is theirs to change. His note: "Until I accept, the surface says a model
 * drafted it. A draft I have changed is kept on this device through a reload, like words not sent, until I accept it or
 * clear it."
 */

/** What a shape's parser makes of the fields: the draft, or its first problem in plain words, like "the options need at least two". */
export type DraftFit<T> = { value: T } | { problem: string };

/** What accepting a draft asks the app's seam to do: one request, made by the person's own click. */
export type DraftAccept = { action: string; targets: Pointer[]; inputs?: Record<string, unknown> | undefined };

/**
 * An app's surface for one draft shape, by the shape's name in the mount's `drafts`. With it, the shape's parser: the mount
 * parses a draft with it before the surface sees anything, and again before Accept, since the person may have changed it.
 */
export type DraftSurface<T = unknown> = {
  /** The shape in the person's words, as the mount says it: "a rule", "a reminder". */
  what: string;
  /** Who owns it, as a Canvas says. */
  owner: string;
  /** Its own styles. The shell never styles it, row S11. */
  css?: string | undefined;
  /** Step 1.53: it asks to take the page's sheet, so the base's parts draw in it as on the page. */
  parts?: boolean | undefined;
  /** The shape's own parser. It never throws: a field that does not fit is a problem in words. */
  parse(fields: unknown): DraftFit<T>;
  /** What it opens with when a person starts one by hand, with every model off, row J10. */
  empty: T;
  /** Draws it. `change` is the person's: every field is theirs. */
  body(draft: { value: T; change(next: T): void }): ReactNode;
  /** What Accept asks the app's seam to do, or a problem in words when the draft cannot be accepted as it is. */
  accept(value: T): DraftAccept | { problem: string };
};

/** The mount's drafts, by shape. Each surface is typed for its own shape where the app writes it. */
export type DraftSurfaces = Readonly<Record<string, DraftSurface>>;

/** A draft on the stage. `by` is who drafted it, null when the person started it by hand. */
export type OpenDraft = { shape: string; value: unknown; by: string | null; model: boolean; changed: boolean };

export const article = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);

/** The shape's own words, without the article an app may have given: "a rule" is "rule". */
export const bare = (what: string) => what.replace(/^(a|an)\s+/i, "");

/**
 * What the mount makes of a draft that came back: one it can open, or its words for why not, row J10, from the mount's
 * page. A draft that names a shape with no surface, or does not parse as its shape, never reaches a surface, and nothing
 * is kept or written.
 */
export function fitDraft(draft: PortDraft, drafts: DraftSurfaces | undefined, by: string, model: boolean): { open: OpenDraft } | { says: string } {
  const surface = drafts?.[draft.shape];
  if (!surface) return { says: `This app has nowhere to show a draft of ${article(draft.shape)}. Nothing changed.` };
  let fit: DraftFit<unknown>;
  try {
    fit = surface.parse(draft.fields);
  } catch {
    fit = { problem: "it could not be read" };
  }
  if ("problem" in fit) return { says: `The agent's draft did not fit ${article(bare(surface.what))}: ${fit.problem}. Nothing changed.` };
  return { open: { shape: draft.shape, value: fit.value, by, model, changed: false } };
}

/**
 * The mount's page: an app finds a shape with no surface before it ships. Its own check names every shape its plug may
 * draft, and this answers which have no surface. None is what passes.
 */
export const draftsMissing = (shapes: readonly string[], drafts: DraftSurfaces | undefined): string[] => shapes.filter((s) => !drafts?.[s]);

/** What the frame says above a draft. Until it is accepted, one a model made says so. */
export function draftWords(d: OpenDraft, what: string): string {
  const it = bare(what);
  const head = d.by ? (d.model ? `A model, ${d.by}, drafted this ${it}.` : `${d.by} drafted this ${it}.`) : `A new ${it}, in your own words.`;
  return `${head}${d.by && d.changed ? " You have changed it." : ""} It changes nothing until you accept it.`;
}

/**
 * Where a changed draft is kept: one for each person, on the device, like words not sent, row S7a. Only a draft the
 * person changed is kept. Accept and Clear take it away.
 */
export const draftStore = (store: KeyStore, user: string) => {
  const key = `wx.draft.${user}`;
  return {
    read(drafts: DraftSurfaces | undefined): OpenDraft | null {
      try {
        const kept = JSON.parse(store.getItem(key) ?? "null") as OpenDraft | null;
        const surface = kept && drafts?.[kept.shape];
        if (!kept || !surface) return null;
        const fit = surface.parse(kept.value);
        return "value" in fit ? { ...kept, value: fit.value, changed: true } : null;
      } catch {
        return null;
      }
    },
    keep(d: OpenDraft | null) {
      if (d?.changed) store.setItem(key, JSON.stringify(d));
      else store.removeItem(key);
    },
  };
};
