import type { HTMLAttributes } from "react";
import { cx } from "./cx";

export type TagProps = HTMLAttributes<HTMLSpanElement> & {
  /** A tag is plain unless it means caution, failure, good, or info. It is never the blue, row L7. */
  tone?: "plain" | "caution" | "failure" | "good" | "info";
};

const tones = {
  plain: "border-border-2 text-text-2",
  caution: "border-attn text-attn",
  failure: "border-bad text-bad",
  good: "border-good text-good",
  info: "border-info text-info",
} as const;

/** A tag: the app's own word for what something is. In sentence case, row L8. One line: a long one ends in an ellipsis. */
export function Tag({ tone = "plain", className, ...rest }: TagProps) {
  return <span className={cx("block w-fit max-w-full truncate rounded-sm border px-2 font-num text-xs", tones[tone], className)} {...rest} />;
}
