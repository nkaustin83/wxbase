import { cx } from "./cx";

export type CountProps = {
  /** How many. The count is decisions only, row F7. */
  n: number;
  /** What one is called, and many, for a screen reader. Like "decision needs you" and "decisions need you". */
  says: { one: string; other: string };
  className?: string;
};

const plural = new Intl.PluralRules("en");
const whole = new Intl.NumberFormat("en");

/** Past this, the count shows the most it shows, with a plus. A screen reader still hears the whole number. */
export const COUNT_MOST = 999;

/**
 * The mark for needs you. Row L4: it is a count in every look, never a dot.
 * Row L6: it never moves. Row L7: its color is one of the blue's uses.
 */
export function Count({ n, says, className }: CountProps) {
  const shown = n > COUNT_MOST ? `${whole.format(COUNT_MOST)}+` : whole.format(n);
  const heard = `${whole.format(n)} ${plural.select(n) === "one" ? says.one : says.other}`;
  return (
    <span className={cx("inline-flex", className)}>
      <span aria-hidden="true" className="wx-count inline-flex items-center rounded-full border border-current px-1 font-num text-xs tabular-nums">
        {shown}
      </span>
      <span className="sr-only">{heard}</span>
    </span>
  );
}
