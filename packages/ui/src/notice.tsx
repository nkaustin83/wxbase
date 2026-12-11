import type { ReactNode } from "react";
import { cx } from "./cx";

export type NoticeProps =
  | { kind: "warning" | "outside"; children: ReactNode }
  /** Row A3: a block says what clears it. */
  | { kind: "block"; children: ReactNode; clears: string };

const tones = {
  warning: "border-attn",
  block: "border-bad",
  outside: "border-border-2",
} as const;

/**
 * Something a person must see before they act: a warning, a block, or an outside effect.
 * Row F4: it never sits inside a fold. It carries a mark, so the lab can check that wherever it lands.
 */
export function Notice(props: NoticeProps) {
  return (
    <p data-wx-never-folded={props.kind} className={cx("m-0 grid gap-1 rounded-sm border px-3 py-2 text-sm text-text wrap-anywhere", tones[props.kind])}>
      <span>{props.children}</span>
      {props.kind === "block" ? <span className="text-text-2">{props.clears}</span> : null}
    </p>
  );
}
