import { type Opens, type Ref, type Section } from "@wxbase/contracts";
import { NoteMark } from "./notes";
import { SectionWords } from "./long";
import { recordOpened, RowName, RowOpens, RowValue, rowKey } from "./outside";
import { readAs, useReads } from "./reads";
import { TalkMark } from "./talk";

// A record's sections, as a float draws them, and from step 2.49 as a layer does, on a record's page and in a float.

/** The marks beside a row that opens a record: its channel's, when the row names its thing by its name, and its note's. */
function RowMarks({ label, opens }: { label: string; opens: Opens }) {
  const of = recordOpened(opens);
  if (!of) return null;
  return (
    <>
      {label === of.label ? <TalkMark of={of} className="mr-2" /> : null}
      <NoteMark of={of} />
    </>
  );
}

/** `name`: what a section with no name of its own is called for a screen reader. */
export function Sections({ of, name, onOpen }: { of: readonly Section[]; name: string; onOpen: (r: Ref, from: DOMRect) => void }) {
  const way = useReads();
  if (!of.length) return null;
  // Step 1.103, row S17: a name takes what it needs and its value the rest. They had half each, so a long one broke beside
  // empty room. The last column is a speech mark's. Step 2.15: the sections share the columns, so their values line up.
  return (
    <div className="grid grid-cols-[minmax(0,max-content)_minmax(0,max-content)_minmax(0,1fr)_auto] gap-y-3">
      {of.map((s, i) => (
        <section key={s.label ?? i} aria-label={s.label ?? name} className="col-span-full grid grid-cols-subgrid gap-y-1">
          {s.label ? <h3 className="col-span-full m-0 text-xs font-label text-text-2">{s.label}</h3> : null}
          <SectionWords of={s} />
          <ul className="col-span-full m-0 grid list-none grid-cols-subgrid p-0">
            {s.rows.map((r) => {
              const value = readAs(way, r.value, r.detail);
              return (
                <li key={rowKey(r)} className="relative col-span-full grid grid-cols-subgrid items-center border-b border-border last:border-b-0">
                  <RowOpens opens={r.opens} says={`${r.label}: ${value}`} onOpen={onOpen} className="col-span-3 grid grid-cols-subgrid py-1 hover:bg-bg-2">
                    <RowName label={r.label} line={r.line} className="pr-4 wrap-anywhere" />
                    <RowValue words={value} opens={r.opens} className="text-text-2" />
                  </RowOpens>
                  {/* Row S7e: the speech mark sits beside the row's own button, on a row that names its thing by its name. */}
                  <RowMarks label={r.label} opens={r.opens} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
