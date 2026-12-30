import { type EntityView, type Ref, said, type Sentence } from "@wxbase/contracts";

// The agent's answer in a channel or a thread, row S7e. Nate's answer, Dec 5: "Yes, channels and threads. It answers
// only when asked there, and its line names who asked". Row J10: channels and threads work with every model off, and a
// model never writes. So the agent writes no words of its own: its answer is what each record says, read from the app,
// with each record a mention. It reads the ask only to tell talk from doing. The box takes talk only, Nate's answer:
// "Talk only. Doing things stays in the dock", so an ask to do something is sent there.

/** What the agent can see of one record: its view, or null when the app cannot open it. */
export type Seen = { ref: Ref; view: EntityView | null };

/** Said when an ask reads as something to be done. */
export const DOING_STAYS = "That asks for something to be done. Doing stays in the dock, where it waits for your yes.";

/** The agent's answer: the dock for doing, or what each record says, in the app's own words. */
export function agentAnswer(about: readonly Seen[], doing: boolean): Sentence {
  if (doing) return DOING_STAYS;
  const parts = about.map(({ ref, view }) => {
    if (!view) return `${ref.label} is gone, or the app cannot open it.`;
    const rows = view.sections.flatMap((s) => s.rows).map((r) => `${r.label}: ${r.value}`);
    // Step 2.21: its plain facts are said. Its long words are named, and not read out: they are on its page, whole.
    const long = view.sections.filter((s) => s.text ?? s.detail).map((s) => `${s.label ?? "Its long words"}: on its page, to read there`);
    const facts = view.says ?? view.detail;
    const all = [...(facts ? [facts.replace(/[.\s]+$/, "")] : []), ...rows, ...long];
    return all.length ? `${ref.label} says: ${all.join(". ")}.` : `${ref.label} says nothing more than its name.`;
  });
  if (!parts.length) return "There is no record here for me to read.";
  return said(parts.join(" "), ...about.map((s) => s.ref));
}
