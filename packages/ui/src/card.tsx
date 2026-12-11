import type { HTMLAttributes } from "react";
import { cx } from "./cx";

export type CardProps = HTMLAttributes<HTMLElement> & {
  /** The card to start with. Its border is the blue, one of the blue's uses, row L7. */
  startHere?: boolean;
};

/** A card. A thin full border, never a stripe down one edge. Row L5. */
export function Card({ startHere = false, className, ...rest }: CardProps) {
  return <article className={cx("grid min-w-0 gap-1 rounded-lg border border-border bg-surface px-4 py-3 wrap-anywhere", startHere && "wx-outline", className)} {...rest} />;
}

/** The Start here flag, on the card to start with. Once a decision is made, it reads Next. Rows F5 and L7. */
export function StartHere({ next }: { next?: boolean }) {
  return <span className="wx-start-here text-xs font-label">{next ? "Next" : "Start here"}</span>;
}
