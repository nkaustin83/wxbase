import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Primary is the one call on a card. Plain is every other button. Quiet is a low action, like Undo. */
  tone?: "primary" | "plain" | "quiet";
  /** This button is the card's verb. Row F4: the verb never sits inside a fold. */
  verb?: boolean;
  /**
   * Step 1.95, rows S16 and J5, Nate's pick, Dec 22: "Line up all of them". A quiet button at an edge has no box to see, so its
   * words end, or start, where the rest does. It hangs past that edge by its own space, which is a float's, the pane's and a
   * phone's own, so nothing cuts it. It has no line at either side, since one alone is a stripe, row L5. The
   * room they took goes to the side away from the edge, so the place you press stays as big as it is.
   */
  edge?: "start" | "end" | undefined;
};

const tones = {
  primary: "border-accent bg-accent font-label text-on-accent",
  plain: "border-border-2 bg-surface text-text hover:border-text",
  quiet: "wx-quiet border-transparent bg-transparent text-text-2 hover:text-text",
} as const;

const edges = {
  start: "-ml-3 border-x-0 pr-[calc(var(--wx-space-3)+var(--wx-line)*2)]",
  end: "-mr-3 border-x-0 pl-[calc(var(--wx-space-3)+var(--wx-line)*2)]",
} as const;

/**
 * A button. It answers a press with a small give, row L6. Step 2.22: it is never narrower than its longest word. A card lets its
 * words break anywhere, and its buttons took that from it, so in a tight row they broke in the middle of a word. Step 2.33, his pick on
 * small-older: on a phone it is as tall as a finger needs. It was 28 px.
 */
export function Button({ tone = "plain", verb = false, edge, type = "button", className, ...rest }: ButtonProps) {
  return (
    <button
      type={type === "submit" ? "submit" : type === "reset" ? "reset" : "button"}
      data-wx-never-folded={verb ? "verb" : undefined}
      data-edge={edge}
      className={cx(
        "wx-btn inline-flex items-center justify-center gap-2 rounded-sm border px-3 py-1 text-sm leading-normal wrap-break-word max-desk:min-h-[var(--wx-press-area)] disabled:cursor-not-allowed disabled:opacity-50",
        tones[tone],
        edge && edges[edge],
        className,
      )}
      {...rest}
    />
  );
}
