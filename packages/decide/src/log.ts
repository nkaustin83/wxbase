// The call log's shape. Tokens, cost, and time, and none of the person's words: every field is a number, an id, or one
// word from a fixed list, and a record with any other field is refused.
import { Band, Slug, When, Words } from "@wxbase/contracts";
import { z } from "zod";
import { failures, FloorReason, type LaneRules } from "./formats";

export const CallRecord = z.strictObject({
  job: Slug,
  at: When,
  /** The model the lane asked for, or "off". */
  asked: Words,
  /** Improvement 1: the model the response says answered. Null when no call went out, or the answer did not say. */
  answered: Words.nullable(),
  tokensIn: z.int().nonnegative().nullable(),
  tokensOut: z.int().nonnegative().nullable(),
  costUsd: z.number().nonnegative().nullable(),
  ms: z.number().nonnegative(),
  outcome: z.enum(["ok", "floor"]),
  reason: FloorReason.nullable(),
  band: Band.nullable(),
});
export type CallRecord = z.infer<typeof CallRecord>;

/** An app's call log. It parses every record on the way in, so a field with the person's words cannot get into it. */
export function callLog() {
  const records: CallRecord[] = [];
  return {
    add(r: CallRecord) {
      records.push(CallRecord.parse(r));
    },
    all(): readonly CallRecord[] {
      return records;
    },
    /**
     * Improvement 7: how many of a job's calls failed to its floor. A floor by design, with the model off or a line
     * closed, is not a failure, and is not counted at all. With a window, it reads the latest calls. With the window
     * unset, it reads every call so far: unset is its own state, never a stand-in number.
     */
    floorRate(job: string, window: LaneRules["window"]): { failed: number; calls: number } {
      const tried = records.filter((r) => r.job === job && r.reason !== "off" && r.reason !== "line-closed");
      const latest = window.state === "set" ? tried.slice(-window.value) : tried;
      return { failed: latest.filter((r) => r.reason !== null && failures.includes(r.reason)).length, calls: latest.length };
    },
  };
}
export type CallLog = ReturnType<typeof callLog>;
