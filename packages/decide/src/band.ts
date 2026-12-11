// Improvement 4: one vocabulary and one function. The file line and the call line make three bands.
import { type Action, type Band, needsYes } from "@wxbase/contracts";
import type { Line } from "./formats";

/** A pick's two numbers. */
export type Numbers = { probability: number; confidence: number };

/** A job's lines that are open now. The call line, and the file line if it has one and it is open. */
export type OpenLines = { call: Line; file: Line | null };

/** Improvement 2: a missing number fails the call. It is never taken as 1. */
export class MissingNumber extends Error {}

const clears = (n: Numbers, l: Line) => n.probability >= l.p && n.confidence >= l.confidence;

/**
 * Turns a pick's numbers into a band. At or above the file line, sure. At or above the call line, likely. Below, unsure.
 * Row J4: an action that needs a yes is never sure, whatever the numbers. That is an outside effect, or a change with no
 * Undo. Compensate is not Undo. Such an action arrives as a call at most.
 */
export function band(n: Numbers, lines: OpenLines, action: Action): Band {
  if (!Number.isFinite(n.probability) || !Number.isFinite(n.confidence)) throw new MissingNumber("A pick came back without its probability or its confidence.");
  if (lines.file && clears(n, lines.file) && !needsYes(action)) return "sure";
  if (clears(n, lines.call)) return "likely";
  return "unsure";
}
