import { type EntityView, type Layer, type LayerKept, OpenedLayer, type Ref } from "@wxbase/contracts";
import { cx, Fold, FoldKeep } from "@wxbase/ui";
import { createContext, use, useEffect, useState } from "react";
import { NotRead } from "./not-read";
import { BasicOrDetail, saidTwoWays, sectionTwoWays } from "./reads";
import { Sections } from "./sections";
import { Sentences } from "./sentences";

// Step 2.49, release 0.13.0, Part C, row S5: a record that opens a little deeper each time. Its line is on top, and under its sections are
// layers the app names, in order. A person stops when they know enough. More than one may be open, so opening one never moves another
// away from under the hand. On a record's page, which are open is in the address. In a float the fold keeps it, as it keeps every other.

/** Reads a layer that comes later, from the app. The mount gives it, with who is asking. */
export type LayerDoor = (of: Ref, layer: string, signal: AbortSignal) => Promise<unknown>;
export const LayerContext = createContext<LayerDoor | null>(null);

/** Which layers are open, for a page whose address says so. */
export type OpenLayers = { ids: readonly string[]; set: (ids: readonly string[]) => void };
/** What a float keeps an open layer by, and the ones of a record that are open there. So Open the full record brings them along. */
const floatKey = (of: Ref, id: string): string => `layer:${of.app}/${of.type}/${of.id}/${id}`;
export const openInFloat = (of: Ref, folds: readonly string[]): string[] => folds.filter((f) => f.startsWith(floatKey(of, ""))).map((f) => f.slice(floatKey(of, "").length));
export const toggled = (ids: readonly string[], id: string, open: boolean): string[] => (open ? [...ids.filter((x) => x !== id), id] : ids.filter((x) => x !== id));

/** What an app answered, by its contract. An answer for another layer is no answer. */
async function readLayer(door: LayerDoor | null, of: Ref, id: string, signal: AbortSignal): Promise<OpenedLayer> {
  if (!door) throw new Error(`${of.label} says that its layer ${id} comes later, and the app's seam has no way to read it. Give it layer.`);
  const got = OpenedLayer.parse(await door(of, id, signal));
  if (got.id !== id) throw new Error(`The app was asked for the layer ${id}, and answered ${got.id}.`);
  return got;
}

const headTwoWays = (v: EntityView): boolean => saidTwoWays(v.says, v.detail) || v.sections.some(sectionTwoWays);
/** What a record says under its title, and under that the switch, where the record says anything two ways. */
export const hasSwitch = headTwoWays;

type Got = { of: EntityView; again: number; is: OpenedLayer | "failed" };

function Holds({ layer, view, onOpen }: { layer: OpenedLayer; view: EntityView; onOpen: (r: Ref, from: DOMRect) => void }) {
  if ("notKept" in layer)
    return (
      <p data-layer-not-kept="" className="m-0 text-text-2 wrap-anywhere">
        <Sentences words={layer.notKept} />
      </p>
    );
  return (
    <>
      <Sections of={layer.sections} name={layer.name} onOpen={onOpen} />
      {/* The record's own switch is over all of it. Where the record has none, the layer that needs one has it. */}
      {!headTwoWays(view) && layer.sections.some(sectionTwoWays) ? <BasicOrDetail of={layer.name} /> : null}
    </>
  );
}

/** Step 2.65: whether all of a layer was kept, as the app says it. What was read says it over what was said before it was read. */
const keptOf = (...of: (Layer | OpenedLayer | "failed" | undefined)[]): LayerKept | undefined => of.flatMap((l) => (l && l !== "failed" && "kept" in l && l.kept ? [l.kept] : []))[0];

type OneProps = { layer: Layer; view: EntityView; onOpen: (r: Ref, from: DOMRect) => void; page?: OpenLayers | undefined };

function OneLayer({ layer, view, onOpen, page }: OneProps) {
  const door = use(LayerContext);
  const memory = use(FoldKeep);
  const keep = floatKey(view.ref, layer.id);
  const [own, setOwn] = useState(() => memory?.isOpen(keep) ?? false);
  const [got, setGot] = useState<Got | null>(null);
  const [again, setAgain] = useState(0);
  const open = page ? page.ids.includes(layer.id) : own;
  const later = "later" in layer;
  // One that was read stays read while its record does. A record that was read again has it read again, and what was there stands till then.
  const due = later && open && !(got?.of === view && got.again === again);
  const { id } = layer;
  useEffect(() => {
    if (!due) return undefined;
    const stop = new AbortController();
    const land = (is: Got["is"]) => (stop.signal.aborted ? undefined : setGot({ of: view, again, is }));
    readLayer(door, view.ref, id, stop.signal).then(land, (e: unknown) => {
      if (!stop.signal.aborted) console.error(e);
      land("failed");
    });
    return () => stop.abort();
  }, [due, door, view, again, id]);
  if ("notKept" in layer)
    return (
      <div className="grid gap-px pl-[calc(var(--wx-space-3)+var(--wx-line)*2)] text-sm">
        <span className="text-text-2">{layer.name}</span>
        <Holds layer={layer} view={view} onOpen={onOpen} />
      </div>
    );
  const is = later ? got?.is : layer;
  const kept = keptOf(is, layer);
  return (
    <Fold
      label={layer.name}
      openLabel={layer.name}
      open={open}
      onOpenChange={(next) => {
        setOwn(next);
        page?.set(toggled(page.ids, id, next));
      }}
      {...(page ? {} : { keep })}
      beside={
        kept ? (
          <span data-layer-kept={kept === "whole" ? "whole" : "part"} className="mr-auto text-xs text-text-2">
            {kept === "whole" ? "Kept whole" : "Kept in part"}
          </span>
        ) : null
      }
    >
      <div data-layer-holds="" className="grid gap-3 pl-[calc(var(--wx-space-3)+var(--wx-line)*2)] text-sm">
        {kept && kept !== "whole" ? (
          <p data-layer-part="" className="m-0 text-text-2 wrap-anywhere">
            <Sentences words={kept.part} />
          </p>
        ) : null}
        {is === undefined ? (
          <p role="status" className="m-0 text-text-2">
            Opening.
          </p>
        ) : is === "failed" ? (
          <NotRead says="It could not be read." again={() => setAgain(again + 1)} />
        ) : (
          <Holds layer={is} view={view} onOpen={onOpen} />
        )}
      </div>
    </Fold>
  );
}

/**
 * The layers of a record, in the app's order. A list, so a screen reader says how many there are and which this one is. `page`: on a
 * record's own page, which are open, by the address. `idOf` names each one's place on the page, for the strip on a phone.
 */
export function Layers({ view, onOpen, page, idOf, className }: { view: EntityView; onOpen: (r: Ref, from: DOMRect) => void; page?: OpenLayers | undefined; idOf?: ((id: string) => string) | undefined; className?: string }) {
  const layers = view.layers ?? [];
  if (!layers.length) return null;
  return (
    <ol aria-label="Deeper, a layer at a time" data-layers="" className={cx("m-0 grid list-none p-0", page ? "rounded-lg border border-border bg-surface" : "border-t border-border")}>
      {layers.map((l) => (
        <li key={l.id} id={idOf?.(l.id)} data-layer={l.id} className={cx("border-b border-border py-2 last:border-b-0", page && "px-3", className)}>
          <OneLayer layer={l} view={view} onOpen={onOpen} page={page} />
        </li>
      ))}
    </ol>
  );
}
