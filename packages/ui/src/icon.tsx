// The base's icons. Nate, Dec 8: "Use HugeIcons as the first set of icons for the WX base. Its free set is MIT. Put it
// behind one part in ui, so no other package imports it and the set can be swapped in one file." Row P6: a lint fails
// an import of the set anywhere but here, and the paid set everywhere.
//
// An icon is ink: it takes the color of the words around it, so it follows the look like text, and a theme sets nothing
// for it, row L2. Its size is a token. It is never the only name for what it is on: the control it sits in names it in
// words, for a screen reader and a tip.
import { Mic01Icon, MicOff01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cx } from "./cx";

/** The icons the base uses, by its own names. Swapping the set means changing this list and the two imports above. */
const SET = {
  mic: Mic01Icon,
  /** Step 2.25: talking does not work here. */
  "mic-off": MicOff01Icon,
} as const;

export type IconName = keyof typeof SET;
export const iconNames = Object.keys(SET) as IconName[];

export type IconProps = { name: IconName; className?: string };

/** One icon, in the ink of the words around it. Hidden from a screen reader: its control says what it is. */
export function Icon({ name, className }: IconProps) {
  return <HugeiconsIcon icon={SET[name]} color="currentColor" aria-hidden="true" focusable="false" data-icon={name} className={cx("wx-icon", className)} />;
}
