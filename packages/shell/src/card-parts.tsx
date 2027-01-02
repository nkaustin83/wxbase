import type { Call, Card, Ref, Sentence } from "@wxbase/contracts";
import { Fold } from "@wxbase/ui";
import { RowName, RowOpens, RowValue, rowKey } from "./outside";
import { BasicOrDetail, readAs, saidTwoWays, useReads } from "./reads";
import { Sentences } from "./sentences";

// The parts of a card that the Brief's page of cards and one thing at a time both draw, so both say the same of it. Step 2.65 took them
// out of brief.tsx as they were.

export type DecideCard = Extract<Card, { section: "decide" }>;

/** Who made a card. Step 2.50, item 89: the app itself goes by its name. "The app" said nothing beside a card that a rule made. */
const byWords = { person: "A person", agent: "The agent", model: "A model", rule: "A rule" } as const;
/** Only a model can be not sure. An unsure card a rule prepared, as a job's floor with the model off, says the rule did. */
export const madeBy = (card: DecideCard, app: string): string => {
  const by = card.evidence[0]?.by ?? "system";
  return card.band === "unsure" && by === "model" ? "A model was not sure" : by === "system" ? app : byWords[by];
};

/** Row F1: what a card that waits on the person says when the app gives it no words of its own. */
export const WAITS_ON_YOU = "It waits on you. Open it.";
export const refusal = (r: Sentence | { refused: Sentence } | null): r is { refused: Sentence } => typeof r === "object" && r !== null && "refused" in r;
/**
 * Row F1, Nate's answer on waits-on-me: a card that waits on the person looking leads with the app's call for them, or with Open it, the
 * floor. Null is Open it. It opens what the card names, step 1.94, or what the card is about, where its own actions are.
 */
export const leadOf = (card: DecideCard, me: string | undefined): Call | null => (!!card.waitsOn && me !== undefined && card.waitsOn.who === me ? (card.waitsOn.call ?? null) : card.call);

/** Where a card was read, and when. */
export function From({ card }: { card: Card }) {
  return (
    <p className="m-0 text-xs text-text-2" data-evidence="">
      From:{" "}
      {card.evidence.map((e, i) => (
        <span key={`${e.source}${i}`}>
          {i ? ", " : ""}
          {e.source}, as of {new Date(e.asOf).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          {e.stale ? <b className="font-normal text-attn"> Check how fresh it is.</b> : null}
        </span>
      ))}
    </p>
  );
}

/** What is behind a card: its rows, how to take it back, and where it was read. `from` is off where that line stands on the card itself. */
export function Work({ card, call, onOpen, from = true }: { card: Card; call: Call | null; onOpen: (r: Ref, from?: DOMRect) => void; from?: boolean }) {
  const way = useReads();
  return (
    <Fold label="Show the work" openLabel="Hide the work" keep={`${card.id}.work`}>
      <div className="grid gap-2 border-t border-border pt-2 text-sm">
        {card.rows.length ? (
          <ul className="m-0 grid list-none grid-cols-[minmax(0,max-content)_minmax(0,max-content)_minmax(0,1fr)] gap-y-1 p-0">
            {card.rows.map((r) => (
              <li key={rowKey(r)} className="col-span-full grid grid-cols-subgrid">
                <RowOpens opens={r.opens} says={`${r.label}: ${readAs(way, r.value, r.detail)}`} plain onOpen={onOpen} className="col-span-full grid grid-cols-subgrid hover:text-text">
                  <RowName label={r.label} line={r.line} className="pr-4 text-text-2 wrap-anywhere" />
                  <RowValue words={readAs(way, r.value, r.detail)} opens={r.opens} />
                </RowOpens>
              </li>
            ))}
          </ul>
        ) : null}
        {card.rows.some((r) => saidTwoWays(r.value, r.detail)) ? <BasicOrDetail of="the work" /> : null}
        {call ? (
          <p className="m-0 text-text-2">
            <Sentences words={call.action.takeBack.way === "undo" ? `Undo: ${call.action.takeBack.how}` : call.action.takeBack.way === "compensate" ? `It cannot be undone. ${call.action.takeBack.how}` : "It cannot be taken back."} />
          </p>
        ) : null}
        {from ? <From card={card} /> : null}
      </div>
    </Fold>
  );
}

/** Step 2.65, one thing at a time: the one card's place on the page, which the Brief goes to too. */
export const ONE_CARD = "wx-one-card";
export type OneWay = {
  on: boolean;
  set: (on: boolean) => void;
  /** Takes back what a card's call did. Null once it is, or the words that say why not. `can` is whether there is anything to take back. */
  undo: { can: (card: string) => boolean; run: (card: string) => Promise<Sentence | null> };
  /** Goes to where a yes is given. */
  toWork: () => void;
};
