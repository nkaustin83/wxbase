import type { ReactElement, ReactNode } from "react";

/**
 * A row's buttons, with one at its far end. Step 2.30, from planning's lean: "A button never stands alone on its line when
 * the one before it could come with it." So the last of the rest and the one at the end wrap as one. In a row too narrow
 * for the two of them they part.
 */
export function EndsTogether({ rest, end }: { rest: readonly (ReactElement | null)[]; end: ReactNode }) {
  const shown = rest.filter((b) => b !== null);
  if (!end) return <>{shown}</>;
  return (
    <>
      {shown.slice(0, -1)}
      <div data-ends-together="" className="flex flex-auto flex-wrap items-center gap-2">
        {shown.at(-1)}
        {end}
      </div>
    </>
  );
}
