import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Primary is the one call on a card. Plain is every other button. Quiet is a low action, like Undo. */
  tone?: "primary" | "plain" | "quiet";
  /** This button is the card's verb. Row F4: the verb never sits inside a fold. */
  verb?: boolean;
};

const tones = {
  primary: "border-accent bg-accent font-label text-on-accent",
  plain: "border-border-2 bg-surface text-text hover:border-text",
  quiet: "border-transparent bg-transparent text-text-2 hover:text-text",
} as const;

/** A button. It answers a press with a small give, row L6. */
export function Button({ tone = "plain", verb = false, type = "button", className, ...rest }: ButtonProps) {
  return (
    <button
      type={type === "submit" ? "submit" : type === "reset" ? "reset" : "button"}
      data-wx-never-folded={verb ? "verb" : undefined}
      className={cx(
        "wx-btn inline-flex items-center justify-center gap-2 rounded-sm border px-3 py-1 text-sm leading-normal disabled:cursor-not-allowed disabled:opacity-50",
        tones[tone],
        className,
      )}
      {...rest}
    />
  );
}
