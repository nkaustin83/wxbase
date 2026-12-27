// The Brief's feed and the glance strip.
import { z } from "zod";
import { Action } from "./action";
import { Evidence, Id, Ref, Row, Sentence, Slug, When, Words } from "./base";

/** A sentence that says what to do, and the action that does it. Row F1. */
export const Call = z.object({ says: Words, action: Action });
export type Call = z.infer<typeof Call>;

/**
 * How sure the app is. Sure is filed with Undo. Likely leads with a call. Unsure asks, with a short list.
 * One vocabulary for every app, from the Jev scoping brief.
 */
export const Band = z.enum(["sure", "likely", "unsure"]);
export type Band = z.infer<typeof Band>;

const card = {
  id: Id,
  /** The app's own word for what this is, shown as its tag. */
  kind: Slug,
  /** The app's order. Lower comes first. A person can sort the Brief, and the app's pick keeps its outline. Rows F5, F9. */
  rank: z.int().nonnegative(),
  /**
   * Step 1.25, row F9: when it began to wait, for the Brief's filter by date and its sort by age. A card without one
   * matches no date but Any, and goes after the dated ones under a sort by age.
   */
  since: When.optional(),
  /** The situation. It sits under the call. Row S21: a record it names is a mention. */
  title: Sentence,
  /** What the card is about. Its call acts on these, through the seam. */
  about: z.array(Ref).min(1, "a card is about something"),
  /** Row A5: every card shows its evidence and how fresh it is. */
  evidence: z.array(Evidence).min(1, "every card shows its evidence"),
  /** Row S5: every row opens a float. */
  rows: z.array(Row),
};

/** A card that needs a decision. It leads with a call. Unsure ones carry a short list. */
const DecideCard = z.object({
  ...card,
  section: z.literal("decide"),
  band: z.enum(["likely", "unsure"]),
  call: Call,
  alternates: z.array(Call).max(4, "a short list is at most four"),
  /**
   * Row F1, Nate's answer on waits-on-me, Dec 6: "Open it. The call opens the thing, where its own actions are". Who the
   * card waits on, by the id the app gives a person. When that person is the one looking, the Brief leads with Open it,
   * not the call, so no card tells a person to remind themselves. His note: "Open it is the floor. A port can give the
   * card a better call." `call` is that better call, for them. Step 2.22: `says` is the app's own words over Open it, like "Read
   * the report, then accept it or send it back." Left out, the card says "It waits on you. Open it." With a call, the call's own words lead.
   */
  waitsOn: z.object({ who: Id, call: Call.optional(), says: Words.optional() }).optional(),
  /**
   * Step 1.94, row F1, Lines' door 26, Nate's pick on card-opens, Dec 22: "Yes, the card may name what it opens". What Open
   * it opens, when that is not the thing the card is about, like a page of the app's own, by placeRef. The note, the pin, the
   * tray and Ask stay with what the card is about. Left out, Open it opens the thing.
   */
  opens: Ref.optional(),
});

/**
 * Done for you, listed under Filed for you, with Undo. Row J3. Step 1.101: `line` is the id of the line in the app's own
 * history that filed it, the one the seam's undo takes, so Undo on the card takes back what was done. A card that changed
 * something names it. One that changed nothing has none: Undo makes it a decision again.
 */
const FiledCard = z.object({ ...card, section: z.literal("filed"), band: z.literal("sure"), call: Call, line: Id.optional() });

/** Needs nothing. It sits in the folded Nothing to do section. Row F3. */
const NothingCard = z.object({ ...card, section: z.literal("nothing") });

export const Card = z.discriminatedUnion("section", [DecideCard, FiledCard, NothingCard]).superRefine((c, ctx) => {
  if (c.section === "decide" && c.band === "unsure" && c.alternates.length === 0) {
    ctx.addIssue({ code: "custom", path: ["alternates"], message: "an unsure card asks, with a short list" });
  }
  // Row J4: nothing with an outside effect or no Undo is filed without asking. Compensate is not Undo.
  if (c.section === "filed") {
    const { effect, takeBack } = c.call.action;
    if (effect.reach === "outside") {
      ctx.addIssue({ code: "custom", path: ["call", "action", "effect"], message: "an action with an outside effect is never filed without asking" });
    }
    if (effect.reach !== "nothing" && takeBack.way === "none") {
      ctx.addIssue({ code: "custom", path: ["call", "action", "takeBack"], message: "an action with no Undo is never filed without asking" });
    }
    if (effect.reach !== "nothing" && takeBack.way === "compensate") {
      ctx.addIssue({ code: "custom", path: ["call", "action", "takeBack"], message: "compensate is not Undo, so it is never filed without asking" });
    }
    // Step 1.101, row J3: an Undo with no line to take back does nothing, so a card that changed something names its line.
    if (effect.reach === "inside" && takeBack.way === "undo" && !c.line) {
      ctx.addIssue({ code: "custom", path: ["line"], message: "a filed card that changed something names the line in history that Undo takes back" });
    }
  }
});
export type Card = z.infer<typeof Card>;

/** Row F7: the count is decisions. Cards that need nothing do not add to it. */
export const needsYou = (c: Card): boolean => c.section === "decide";
export const decisionCount = (cards: readonly Card[]): number => cards.filter(needsYou).length;

/** One app's feed, in the app's order. */
export const Feed = z
  .object({
    app: Slug,
    asOf: When,
    cards: z.array(Card),
    /**
     * Step 1.93, rows F6 and S8, Lines' door 25: what the app could not read this time, by how the ids of its cards begin,
     * like "people-". A whole id is its own beginning. No card and a card that could not be read are not the same, so while
     * this names any, the Brief says only what it could read, and a mark on a card it covers stays. The app's own line, its
     * Brief's `stale`, says what was not read in words. Left out, or empty, everything was read.
     */
    notRead: z.array(Id).optional(),
  })
  .superRefine((f, ctx) => {
    const seen = new Set<string>();
    f.cards.forEach((c, i) => {
      if (seen.has(c.id)) ctx.addIssue({ code: "custom", path: ["cards", i, "id"], message: `card id ${c.id} is used twice` });
      seen.add(c.id);
    });
  });
export type Feed = z.infer<typeof Feed>;

/**
 * A figure on the glance strip. Row F8: a number never stands alone. It carries a few words on how to read it.
 * Row S5, as amended Dec 4: it never ships without what it opens.
 */
export const Glance = z.object({
  label: Words,
  value: z.union([z.number(), Words]),
  reading: z.string({ error: "a figure needs a reading" }).trim().min(1, "a figure needs a reading"),
  opens: Ref,
});
export type Glance = z.infer<typeof Glance>;
