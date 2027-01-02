// Usage, kept on the device and sent nowhere. Row S10. Step 1.12.
// Each user's events sit under their own key. A ranking step with no model orders the rail's Suggested stack from them.
// Whether the app asks before it moves anything is not ruled, so the ranking only orders Suggested. It moves nothing else.
import { type Pointer, type Ref, UsageEvent } from "@wxbase/contracts";
import type { KeyStore } from "./settings";

/** How many events a user keeps. The oldest go first. */
export const KEEP = 500;

const keyOf = (user: string) => `wx.usage.${user}`;
const same = (a: Pointer, b: Pointer) => a.app === b.app && a.type === b.type && a.id === b.id;

/** One user's usage, on the device. Every event is checked against the contract on the way in. */
export function usageStore(store: KeyStore, user: string, app: string) {
  const read = (): UsageEvent[] => {
    try {
      const kept: unknown = JSON.parse(store.getItem(keyOf(user)) ?? "[]");
      return Array.isArray(kept) ? kept.flatMap((e) => (UsageEvent.safeParse(e).success ? [UsageEvent.parse(e)] : [])) : [];
    } catch {
      return [];
    }
  };
  return {
    record(did: UsageEvent["did"], target: Ref, at: string) {
      const events = [...read(), UsageEvent.parse({ at, app, did, target })].slice(-KEEP);
      store.setItem(keyOf(user), JSON.stringify(events));
    },
    events: read,
    forget() {
      store.removeItem(keyOf(user));
    },
  };
}
export type UsageStore = ReturnType<typeof usageStore>;

/** Which press each way back takes back. Row S10, from step 1.19. */
const TAKES_BACK = { back: ["first", "later"], undo: ["done"] } as const satisfies Partial<Record<UsageEvent["did"], readonly UsageEvent["did"][]>>;

/**
 * What the app may learn from: the events, less each press a person took back and the take-back itself. Nate's note,
 * Dec 6: "Record Put it back too. The app should not learn from a press I took back." Put it back takes back the last
 * Do this first or Later on the same thing. Undo takes back the last Done.
 */
export function learned(events: readonly UsageEvent[]): UsageEvent[] {
  const out: (UsageEvent | null)[] = [];
  const key = (e: UsageEvent) => `${e.target.app}/${e.target.type}/${e.target.id}`;
  for (const e of events) {
    const takes: readonly string[] | undefined = e.did === "back" || e.did === "undo" ? TAKES_BACK[e.did] : undefined;
    if (!takes) {
      out.push(e);
      continue;
    }
    for (let i = out.length - 1; i >= 0; i--) {
      const was = out[i];
      if (was && key(was) === key(e) && takes.includes(was.did)) {
        out[i] = null;
        break;
      }
    }
  }
  return out.filter((e): e is UsageEvent => e !== null);
}

/**
 * Step 1.86, row S10: what a person did, in words that are true of it. An act on a card is not an open, and the rail said it
 * was. The count and the order are as they were: an open and an act still weigh the same.
 */
const DID = {
  open: { now: "open it", was: "opened it" },
  act: { now: "act on it", was: "acted on it" },
  both: { now: "use it", was: "used it" },
} as const;
const didWords = (uses: readonly UsageEvent[]) => (uses.every((e) => e.did === "open") ? DID.open : uses.every((e) => e.did === "act") ? DID.act : DID.both);

export type Suggestion = { target: Ref; why: string; score: number };

const DAY = 86_400_000;
/** An event counts half as much after two weeks. */
const HALF_LIFE_DAYS = 14;
/** Below this weight, something has not been used in so long that it is no longer suggested. */
const FADED = 0.1;
const weekdays = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
/**
 * The weekday where the event happened, from the date it carries. Step 2.63: the page writes its times in UTC, and then it is the person's own
 * day. On a Thursday night in Chicago the rail said "most Fridays".
 */
const weekdayOf = (at: string) => (at.endsWith("Z") ? new Date(at).getDay() : new Date(`${at.slice(0, 10)}T00:00:00Z`).getUTCDay());
/** Step 2.63: three uses in one evening are no habit. It takes two different weeks to say "most Fridays". */
const daysApart = (uses: readonly UsageEvent[], weekday: number) => {
  const times = uses.filter((e) => weekdayOf(e.at) === weekday).map((e) => Date.parse(e.at));
  return Math.max(...times) - Math.min(...times);
};

/**
 * The ranking step, with no model. Counts and recency order what a user opens and acts on. Something already in reach,
 * pinned or open now, is left out. Something never used never shows. Each suggestion says why, in words a person wrote.
 */
export function rankSuggested(events: readonly UsageEvent[], now: string, o: { inReach?: readonly Pointer[]; limit?: number } = {}): Suggestion[] {
  const at = Date.parse(now);
  const byTarget = new Map<string, { target: Ref; uses: UsageEvent[] }>();
  for (const e of learned(events)) {
    if (e.did !== "open" && e.did !== "act") continue;
    const k = `${e.target.app}/${e.target.type}/${e.target.id}`;
    const t = byTarget.get(k) ?? { target: e.target, uses: [] };
    t.uses.push(e);
    t.target = e.target;
    byTarget.set(k, t);
  }
  const out: (Suggestion & { last: number })[] = [];
  for (const { target, uses } of byTarget.values()) {
    if (o.inReach?.some((p) => same(p, target))) continue;
    const score = uses.reduce((s, e) => s + 0.5 ** (Math.max(0, at - Date.parse(e.at)) / DAY / HALF_LIFE_DAYS), 0);
    const days = uses.map((e) => weekdayOf(e.at));
    const top = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, n: days.filter((x) => x === d).length })).sort((a, b) => b.n - a.n)[0];
    // Unused for about seven weeks, it drops out. Its weight is under a tenth by then.
    if (score < FADED) continue;
    const thisWeek = uses.filter((e) => at - Date.parse(e.at) < 7 * DAY).length;
    const last = Math.max(...uses.map((e) => Date.parse(e.at)));
    const ago = Math.floor((at - last) / DAY);
    const did = didWords(uses);
    const why =
      uses.length >= 3 && top && top.n / uses.length >= 0.6 && daysApart(uses, top.d) > 2 * DAY
        ? `You ${did.now} most ${weekdays[top.d]}.`
        : thisWeek >= 2
          ? `You ${did.was} ${thisWeek}\u00a0times this week.`
          : thisWeek === 1
            ? `You ${did.was} this week.`
            : `You ${did.was} ${uses.length === 1 ? "once" : `${uses.length}\u00a0times`}. The last was ${ago} days ago.`;
    out.push({ target, why, score, last });
  }
  return out
    .sort((a, b) => b.score - a.score || b.last - a.last)
    .slice(0, o.limit ?? 3)
    .map(({ target, why, score }) => ({ target, why, score }));
}
