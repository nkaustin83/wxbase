// Example data for the demo engine. Plain words that fit no one industry, row P3.
// The worst case sits beside it, with the realistic values that break things, row K2.
import type { Action, RunStage } from "@wxbase/contracts";

export type Item = {
  id: string;
  title: string;
  /** Who it is waiting on. Empty when nobody is named. */
  owner: string;
  waitingDays: number;
  /** When it began to wait, as an ISO time. Without one, it is counted back once, from when the engine started. */
  since?: string;
  /** How many other things wait on this one. */
  blocks: number;
  open: boolean;
  /**
   * Closed by Archive it, so it says Archived, as Archive's receipt does. The planning room's walk of step 1.20 found the
   * receipt saying Archived while the record said Closed.
   */
  archived?: boolean;
  /** It looks like a copy of another item. */
  duplicate?: boolean;
  /** Step 2.20: where it stands while it is open, and a second line, for the long list. */
  stage?: RunStage;
  line?: string;
};

/** A person the example names, with an id, row S7b. The lab's people, Ana and Ben, are among them. */
export type Someone = { id: string; name: string };

/**
 * A line of talk the example starts with, row S7e. `on` is an item's id, or "top" for the top record. A line on an item
 * that is not there is in a channel whose record is gone, and `label` is the name it had. `thread` puts it in a thread
 * instead. `by` and `names` are people's ids.
 */
export type SeedLine = {
  id: string;
  on?: string;
  thread?: string;
  label?: string;
  by: string;
  at: string;
  words: string;
  names?: string[];
  replyTo?: string;
  was?: { words: string; at: string }[];
  removed?: string;
  /** The line asks the agent, row S7e. */
  asks?: true;
  /** Said by the agent, for this person, who asked it. */
  agentFor?: string;
  /** The agent's line answers this line. */
  answers?: string;
};

/** A thread the example starts with. `about` is items' ids. `people` and `by` are people's ids. */
export type SeedThread = { id: string; title: string; about: string[]; people: string[]; by: string; at: string };

export type ExampleData = {
  label: string;
  /** The top record: what the whole app is about, like a project or a season. It has a channel too, row S7e. */
  top: { id: string; title: string };
  items: Item[];
  people: Someone[];
  /** The talk it starts with: threads, lines, and when each person last read a channel. */
  talk: { threads: SeedThread[]; lines: SeedLine[]; seen: { who: string; on: string; at: string }[] };
};

export const demo: ExampleData = {
  label: "Demo",
  top: { id: "spring", title: "Orders, spring" },
  items: [
    { id: "i1", title: "The question from Nov 29", owner: "Ana Ruiz", waitingDays: 5, blocks: 2, open: true },
    { id: "i2", title: "The March order", owner: "Ben Okafor", waitingDays: 2, blocks: 0, open: true },
    { id: "i3", title: "A second March order", owner: "Ben Okafor", waitingDays: 2, blocks: 0, open: true, duplicate: true },
    { id: "i4", title: "Last week's invoice", owner: "Chloe Martin", waitingDays: 9, blocks: 1, open: true },
    { id: "i5", title: "The welcome note", owner: "Ana Ruiz", waitingDays: 0, blocks: 0, open: false },
  ],
  people: [
    { id: "ana", name: "Ana Ruiz" },
    { id: "ben", name: "Ben Okafor" },
    { id: "chloe", name: "Chloe Martin" },
  ],
  talk: {
    threads: [
      { id: "th1", title: "Is the second March order a copy?", about: ["i2", "i3"], people: ["ben", "ana"], by: "ben", at: "2026-12-05T10:15:00-06:00" },
      { id: "th2", title: "Chasing the invoice", about: ["i4"], people: ["chloe", "ben"], by: "chloe", at: "2026-12-05T11:00:00-06:00" },
    ],
    lines: [
      { id: "t9", on: "top", by: "chloe", at: "2026-12-04T17:00:00-06:00", words: "Spring orders close on Friday. Anything later goes on the summer list." },
      { id: "t10", thread: "th1", by: "ben", at: "2026-12-05T10:15:00-06:00", words: "These two look like one order to me. The supplier has only one on file." },
      { id: "t11", thread: "th1", by: "ben", at: "2026-12-05T10:20:00-06:00", words: "Can you check the dates on both before we archive one?" },
      { id: "t12", thread: "th2", by: "chloe", at: "2026-12-05T11:00:00-06:00", words: "Ben, can you call them about the shipping line?" },
      { id: "t1", on: "i2", by: "ben", at: "2026-12-05T08:40:00-06:00", words: "The supplier moved the delivery to Friday.", was: [{ words: "The supplier moved the delivery to Thursday.", at: "2026-12-05T08:44:00-06:00" }] },
      { id: "t2", on: "i2", by: "chloe", at: "2026-12-05T08:52:00-06:00", words: "@Ana Ruiz can you check that Friday works for the front desk?", names: ["ana"] },
      { id: "t3", on: "i2", by: "ben", at: "2026-12-05T08:55:00-06:00", words: "I asked them to hold the old slot too.", replyTo: "t1" },
      { id: "t4", on: "i2", by: "ben", at: "2026-12-05T09:02:00-06:00", words: "This was meant for the other order.", removed: "2026-12-05T09:03:00-06:00" },
      { id: "t5", on: "i4", by: "chloe", at: "2026-12-05T09:10:00-06:00", words: "The amount is off by the shipping. I sent them a note." },
      { id: "t13", on: "i4", by: "ben", at: "2026-12-05T09:12:00-06:00", words: "@WX what is this waiting on?", asks: true },
      { id: "t14", on: "i4", by: "ben", agentFor: "ben", at: "2026-12-05T09:12:00-06:00", words: "Last week's invoice says: Waiting on: Chloe Martin. Waiting: 9 days. Blocks: 1 thing.", replyTo: "t13", answers: "t13" },
      { id: "t6", on: "i1", by: "ana", at: "2026-12-04T16:20:00-06:00", words: "I asked for an answer by Friday." },
      { id: "t7", on: "i1", by: "ben", at: "2026-12-04T16:31:00-06:00", words: "Thanks. I will watch for it.", replyTo: "t6" },
      { id: "t8", on: "i9", label: "The old supplier list", by: "ben", at: "2026-12-03T11:00:00-06:00", words: "@Ana Ruiz the old list is merged into Every item now.", names: ["ana"] },
    ],
    seen: [{ who: "ana", on: "i1", at: "2026-12-04T16:31:00-06:00" }],
  },
};

export const worst: ExampleData = {
  label: "Worst case",
  top: { id: "spring", title: "Orders for the Wolfeschlegelsteinhausenbergerdorff-Featherstonehaugh spring and summer season" },
  items: [
    { id: "w1", title: "The question from Maximiliana Alexandrina Wolfeschlegelsteinhausenbergerdorff-Featherstonehaugh about the spring schedule", owner: "Maximiliana Alexandrina Wolfeschlegelsteinhausenbergerdorff-Featherstonehaugh", waitingDays: 1_234, blocks: 2_147_483_647, open: true },
    { id: "w2", title: "Q", owner: "Q", waitingDays: 1, blocks: 1, open: true },
    { id: "w3", title: "李小龍的訂單", owner: "李小龍", waitingDays: 12, blocks: 0, open: true },
    { id: "w4", title: "طلب محمد عبد الله", owner: "محمد عبد الله", waitingDays: 7, blocks: 3, open: true, duplicate: true },
    { id: "w5", title: "🦄 Unicorn Ops 👩🏽‍💻 follow-up", owner: "", waitingDays: 0, blocks: 0, open: false },
  ],
  people: [
    { id: "ana", name: "Ana Ruiz" },
    { id: "ben", name: "Ben Okafor" },
    { id: "max", name: "Maximiliana Alexandrina Wolfeschlegelsteinhausenbergerdorff-Featherstonehaugh" },
    { id: "q", name: "Q" },
    { id: "li", name: "李小龍" },
    { id: "mo", name: "محمد عبد الله" },
  ],
  talk: {
    threads: [
      { id: "th1", title: "🦄 李小龍的訂單 and طلب محمد عبد الله, and whether Maximiliana Alexandrina Wolfeschlegelsteinhausenbergerdorff-Featherstonehaugh has signed off", about: ["w3", "w4", "w1"], people: ["max", "ana", "li", "mo"], by: "max", at: "2026-12-05T09:30:00-06:00" },
    ],
    lines: [
      { id: "t5", thread: "th1", by: "max", at: "2026-12-05T09:30:00-06:00", words: "@Ana Ruiz all three wait on the same signature.", names: ["ana"] },
      {
        id: "t1",
        on: "w1",
        by: "max",
        at: "2026-12-05T08:40:00-06:00",
        words: "@Ana Ruiz the schedule for Wolfeschlegelsteinhausenbergerdorff-Featherstonehaugh-Spring-Delivery-Window-Number-Two moved again, and the new one is attached to nothing yet.",
        names: ["ana"],
      },
      { id: "t2", on: "w1", by: "q", at: "2026-12-05T08:41:00-06:00", words: "ok", replyTo: "t1" },
      { id: "t3", on: "w3", by: "li", at: "2026-12-05T09:00:00-06:00", words: "这个订单明天到。🚚" },
      { id: "t4", on: "w4", by: "mo", at: "2026-12-05T09:05:00-06:00", words: "سأتصل بهم غدا صباحا." },
    ],
    seen: [],
  },
};

/** What the demo app can do. One inside with Undo, one outside with no way back, and one that compensates. Row J4. */
export const actions: Action[] = [
  { id: "close-item", verb: "Close it", effect: { reach: "inside" }, takeBack: { way: "undo", how: "Reopen it from the list." } },
  { id: "send-reminder", verb: "Send a reminder", effect: { reach: "outside", what: "An email to the person it waits on" }, takeBack: { way: "none" } },
  { id: "archive-item", verb: "Archive it", effect: { reach: "inside" }, takeBack: { way: "compensate", how: "Restore it from the archive, with a new date." } },
  /** Leave it as it is. It reaches nothing. */
  { id: "keep-item", verb: "Keep it", effect: { reach: "nothing" }, takeBack: { way: "none" } },
];
