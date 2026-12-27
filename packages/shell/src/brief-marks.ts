import { type Act, type Card, type Feed, type Line, Sentence } from "@wxbase/contracts";
import { type Asked, type BriefMarks, lineMark, noMarks } from "./brief";
import type { KeyStore } from "./settings";

// Step 1.71, row S8: the Brief's marks, Done, Later, unfiled, and the card put first, kept on the device for each person
// and each app, so a reload keeps them. Nate's ruling, Dec 20: "Keep Done, Later and first through a reload now. On the
// device, for each person and each app, the way pins and notes are kept. Step 2.3 still decides what a saved workspace
// brings back."

/** Where one person's marks are kept. `apart` is the lab's other data, which has its own. */
export const marksKey = (user: string, apart?: string) => `wx.brief.${user}${apart ? `.${apart}` : ""}`;

const flags = (v: unknown): Record<string, true> => (v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, on]) => on === true)) as Record<string, true> : {});

/** Marks as kept, read back. Anything that is not a mark is left out, so a bad value never stops the Brief. */
export function parseMarks(raw: string | null): BriefMarks {
  try {
    const v = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (!v || typeof v !== "object") return noMarks;
    const done: Record<string, Sentence> = {};
    for (const [id, says] of Object.entries((v["done"] ?? {}) as Record<string, unknown>)) {
      const s = Sentence.safeParse(says);
      if (s.success) done[id] = s.data;
    }
    const asked: Record<string, Asked> = {};
    for (const [id, a] of Object.entries((v["asked"] ?? {}) as Record<string, unknown>)) {
      const { ask, at } = (a ?? {}) as Record<string, unknown>;
      if (typeof ask === "string" && typeof at === "string" && !Number.isNaN(Date.parse(at))) asked[id] = { ask, at };
    }
    return { done, later: flags(v["later"]), unfiled: flags(v["unfiled"]), first: typeof v["first"] === "string" ? v["first"] : null, asked, changed: flags(v["changed"]) };
  } catch {
    return noMarks;
  }
}

export function marksStore(store: KeyStore) {
  return {
    read: (key: string): BriefMarks => parseMarks(store.getItem(key)),
    write: (key: string, m: BriefMarks) => {
      const none = !m.first && ![m.done, m.later, m.unfiled, m.asked, m.changed].some((x) => Object.keys(x).length);
      if (none) store.removeItem(key);
      else store.setItem(key, JSON.stringify(m));
    },
  };
}

const keepOnly = <T>(r: Readonly<Record<string, T>>, has: (id: string) => boolean): Readonly<Record<string, T>> => {
  const left = Object.entries(r).filter(([id]) => has(id));
  return left.length === Object.keys(r).length ? r : Object.fromEntries(left);
};
/** The same marks without those `has` says no to. The same object when nothing goes, so nothing is written or drawn. */
function settle(m: BriefMarks, has: (id: string) => boolean): BriefMarks {
  const next: BriefMarks = {
    done: keepOnly(m.done, has),
    later: keepOnly(m.later, has),
    unfiled: keepOnly(m.unfiled, has),
    first: m.first && !has(m.first) ? null : m.first,
    asked: keepOnly(m.asked, has),
    changed: keepOnly(m.changed, has),
  };
  return (Object.keys(next) as (keyof BriefMarks)[]).every((k) => next[k] === m[k]) ? m : next;
}
const isLine = (id: string) => id.startsWith("line:");
/** All that one card, or one line, holds. */
const markOf = (m: BriefMarks, id: string) => JSON.stringify([m.done[id] ?? null, m.asked[id] ?? null, m.later[id] ?? null, m.unfiled[id] ?? null, m.changed[id] ?? null, m.first === id]);
/**
 * Step 2.12, row S8: whether a read may let go of a mark. It may only when the page asked for it after this device held the mark.
 * A read asked for before a press here, or before a mark came from another device, knows nothing of it.
 */
const knew = (m: BriefMarks, askedWith: BriefMarks) => (askedWith === m ? () => true : (id: string) => markOf(m, id) === markOf(askedWith, id));

/**
 * Step 1.76, row S8. Nate's pick on kept-done-changed, Dec 21: "It comes back open when what it asks of you changes". The
 * question's words for it: "A different call, a different thing it is about, or a wait that started after your Done opens
 * it again. It counts, and it says "Changed since you marked it done". New words alone, like one more day, leave it done."
 * So what a card asks is its call, the call it has for the person it waits on, and what it is about, by pointer. Its words,
 * its rows, its evidence, and the labels on what it is about are left out. A card that asks for no decision asks nothing.
 * The wait is the card's since, held against the time of the Done, in settledByFeed.
 */
export const askOf = (c: Card): string =>
  c.section === "decide"
    ? JSON.stringify({ call: [c.call.action.id, c.waitsOn?.call?.action.id ?? null], about: c.about.map((r) => `${r.app}/${r.type}/${r.id}`).sort() })
    : "nothing";
/** It asks something new of the person, or its wait began after their Done. */
const asksAgain = (c: Card, a: Asked): boolean => c.section === "decide" && (askOf(c) !== a.ask || (!!c.since && Date.parse(c.since) > Date.parse(a.at)));

/**
 * Step 1.76: each card marked Done keeps what it asked then, and when, so a later feed can tell if it asks again. A card
 * marked Done again says Changed no more. Undo takes its ask away. The same object when nothing changes.
 */
export function stamped(m: BriefMarks, feed: Feed | null, now: string): BriefMarks {
  const cards = new Map((feed?.cards ?? []).map((c) => [c.id, c]));
  let asked = m.asked;
  let changed = m.changed;
  for (const id of Object.keys(m.done)) {
    const card = cards.get(id);
    if (card && !asked[id]) asked = { ...asked, [id]: { ask: askOf(card), at: now } };
    if (changed[id]) changed = Object.fromEntries(Object.entries(changed).filter(([k]) => k !== id));
  }
  asked = keepOnly(asked, (id) => !!m.done[id]);
  return asked === m.asked && changed === m.changed ? m : { ...m, asked, changed };
}

/**
 * Once a feed has arrived, a mark for a card the app no longer sends goes. A line's marks wait for the talk. From step
 * 1.76, a card marked Done that asks again comes back open, and says it changed. A Done kept before step 1.76 has no ask
 * kept, so it takes this feed's, as of now. Step 1.93: a card the app could not read this time is not one it no longer
 * sends, so its marks stay as they are. `askedWith` is the marks as they were when the page asked for this feed.
 */
export const settledByFeed = (m: BriefMarks, feed: Feed, now: string, askedWith: BriefMarks = m): BriefMarks => {
  const counts = knew(m, askedWith);
  const cards = new Map(feed.cards.map((c) => [c.id, c]));
  const unread = feed.notRead ?? [];
  const kept = settle(m, (id) => isLine(id) || cards.has(id) || !counts(id) || unread.some((start) => id.startsWith(start)));
  const again = Object.keys(kept.done).filter((id) => {
    const card = cards.get(id);
    const a = kept.asked[id];
    return !!card && !!a && counts(id) && asksAgain(card, a);
  });
  const open = again.length
    ? {
        ...kept,
        done: keepOnly(kept.done, (id) => !again.includes(id)),
        asked: keepOnly(kept.asked, (id) => !again.includes(id)),
        changed: { ...kept.changed, ...Object.fromEntries(again.map((id) => [id, true as const])) },
      }
    : kept;
  return stamped(open, feed, now);
};
/**
 * Step 1.101, row J3: a filed card that changed nothing has nothing to take back. Once a person unfiles it, it is a decision
 * again, with the same call, in the count and in the list. One that changed something is the app's to send again, once
 * its Undo went through. The same feed when there is none.
 */
export function unfiledAsDecisions(feed: Feed, unfiled: BriefMarks["unfiled"]): Feed {
  const asks = (c: Card) => c.section === "filed" && !!unfiled[c.id] && c.call.action.effect.reach === "nothing";
  if (!feed.cards.some(asks)) return feed;
  return { ...feed, cards: feed.cards.map((c) => (c.section === "filed" && asks(c) ? { ...c, section: "decide", band: "likely", alternates: [] } : c)) };
}
/**
 * Step 2.26, row S7b: an act that was taken back in the Work pane opens its card again. The card said "Done by you" of what was
 * not done any more. A card is the act's when one of its calls is that action, on the same things. So it holds after a reload,
 * and for a press made on another device. The same marks when none is.
 */
export function reopened(m: BriefMarks, feed: Feed | null, act: Act | undefined): BriefMarks {
  if (!act) return m;
  const on = (refs: readonly { app: string; type: string; id: string }[]) => refs.map((r) => `${r.app}/${r.type}/${r.id}`).sort().join(" ");
  const of = on(act.request.targets);
  const its = new Set(
    (feed?.cards ?? []).flatMap((c) =>
      c.section === "decide" && m.done[c.id] && [c.call, c.waitsOn?.call, ...c.alternates].some((x) => x?.action.id === act.request.action) && on(c.about) === of ? [c.id] : [],
    ),
  );
  return settle(m, (id) => !its.has(id));
}
/** Once the talk has arrived, a mark for a line that names this person no more goes. */
export const settledByTalk = (m: BriefMarks, named: readonly Pick<Line, "id">[], askedWith: BriefMarks = m): BriefMarks => {
  const counts = knew(m, askedWith);
  const ids = new Set(named.map(lineMark));
  return settle(m, (id) => !isLine(id) || ids.has(id) || !counts(id));
};
