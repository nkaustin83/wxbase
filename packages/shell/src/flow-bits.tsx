import type { Count, Flow } from "@wxbase/contracts";
import { cx } from "@wxbase/ui";
import type { FlowOpens } from "./flow-drawn";
import { type FlowTimes, saidAt } from "./flow-time";
import { RowOpens } from "./outside";
import type { FlowWay } from "./settings";

// Step 2.56: what stands over a Flow in both of its drawings, wide and narrow.

const ways = [
  { id: "step", name: "By step" },
  { id: "time", name: "By time" },
] as const;
/** Nate's pick on flow-swap, Dec 29: "Yes, a small switch on the Flow". */
export function WaySwitch({ way, onWay }: { way: FlowWay; onWay: (way: FlowWay) => void }) {
  return (
    <div role="group" aria-label="How it is drawn" data-flow-way={way} className="flex w-fit rounded-full border border-border-2 p-px text-xs">
      {ways.map((w) => (
        <button key={w.id} type="button" aria-pressed={w.id === way} onClick={() => onWay(w.id)} className={cx("wx-btn rounded-full px-3 py-px max-desk:min-h-[var(--wx-press-area)]", w.id === way ? "bg-text text-bg" : "text-text-2 hover:text-text")}>
          {w.name}
        </button>
      ))}
    </div>
  );
}

const whole = new Intl.NumberFormat("en");
const amount = (c: Count): string => (typeof c === "number" ? whole.format(c) : `at least ${whole.format(c.atLeast)}`);
/** A Flow holds 500 items at most. When the app has more it says how many, and where all of them are. */
export function MoreOfThem({ flow, onOpen }: { flow: Flow; onOpen: FlowOpens }) {
  if (!flow.more) return null;
  return (
    <p data-flow-more="" className="m-0 flex flex-wrap items-baseline gap-x-2 text-sm text-text-2">
      {whole.format(flow.items.length)} of {amount(flow.more.count)} are here.
      <RowOpens opens={flow.more.opens} says="All of them" onOpen={onOpen} className="wx-opens text-text">
        See all of them
      </RowOpens>
    </p>
  );
}

export const NotFurther = ({ further, f }: { further: string; f: FlowTimes }) => (further === "failed" ? <p role="status" className="m-0 text-sm text-attn">What was before {saidAt(f.from, f.now)} could not be read.</p> : null);
