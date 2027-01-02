// Step 2.20, rows S5, S14 and J4: a long list as a person sees it. What is set stands over it and can be taken off there. The rows
// come a page at a time. What is new waits for a press. Rows can be ticked, and what can be done to them stands under the list, so
// no row moves when the first is ticked. list-rows.ts holds the rules.
import { type Action, type Count, type DayRange, type ListFilter, type ListPart, type ListRow, type ListSet, opensRecord, type Ref, type Sentence } from "@wxbase/contracts";
import { Button, cx, Fold, Notice } from "@wxbase/ui";
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ActionForm, formKey, type Inputs, NotDone, type Pressed, RecordActions, usePress } from "./form";
import { keyboardIsFree } from "./keyboard-free";
import { CollectionFrame, FilterDoorButton } from "./layouts";
import { type Did, didTo, type Group, groupOf, groupRef, IN_LIST, type KeptRows, leftOf, listKey, type ListNow, type ListStore, MOST_TICKED, type News, partsShown, PER, rowsShown, type Short, type Stretch, tickedRefs } from "./list-rows";
import { notUsed, partsOf, withFilter, withGroup, withSort } from "./list-set";
import { Said } from "./mention";
import { NotRead } from "./not-read";
import { NoteMark } from "./notes";
import { recordOpened, RowOpens, RowValue } from "./outside";
import { BasicOrDetail, readAs, saidTwoWays, useReads } from "./reads";
import { SettingsChoice } from "./settings-panel";
import { TalkMark } from "./talk";
import { useUnsentPlaces } from "./unsent";
import { StageTag } from "./work";

const whole = new Intl.NumberFormat("en");
/** The way each pick of a menu is pressed: small to a mouse, and room for a thumb on a phone. */
const PICK = "wx-btn max-w-full rounded-full border px-2 py-px text-sm pointer-coarse:px-3 pointer-coarse:py-2";
const amount = (c: Count): string => (typeof c === "number" ? whole.format(c) : `at least ${whole.format(c.atLeast)}`);
const useList = (store: ListStore): ListNow => useSyncExternalStore(store.watch, store.now, store.now);

/** What the page shows as set: what the app used. While a new set is out, or when it could not be read, what was asked. */
const setShown = (n: ListNow): ListSet => (n.busy || n.failed ? (n.asked ?? n.page?.used ?? {}) : (n.page?.used ?? {}));

/** The list a place shows, read while the place is on the stage. A place that was left comes back as it was. */
export function useListPlace(store: ListStore, list: Parameters<ListStore["show"]>[0] | null, set: ListSet | undefined, kept: () => KeptRows | undefined) {
  const latest = useRef(kept);
  useEffect(() => {
    latest.current = kept;
  });
  // Leaving comes first: this effect's end runs before the next list is asked for.
  useEffect(() => (list ? () => store.hide() : undefined), [store, list]);
  // Back may bring the page whole, as it was. They had left the list all the same, and Undo is there until they do.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => (e.persisted ? store.wasLeft() : undefined);
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, [store]);
  useEffect(() => {
    if (list) store.show(list, set, latest.current());
  }, [store, list, set]);
}

/** How far the list on the stage is scrolled. */
export const listScroll = (): number => document.querySelector("[data-long-list]")?.closest("[data-scroll-region]")?.scrollTop ?? 0;

/* What is set, in the filter icon's menu. */

/** Many picks of one filter, each on or off. More than a screen can hold are found by typing. */
const MANY = 12;
function Picks({ filter, value, onChange }: { filter: Extract<ListFilter, { options: unknown }>; value: readonly string[]; onChange: (v: string[] | null) => void }) {
  const id = useId();
  const [find, setFind] = useState("");
  const words = find.trim().toLowerCase();
  const shown = filter.options.filter((o) => value.includes(o.id) || o.name.toLowerCase().includes(words));
  const pick = (o: string) => {
    const on = value.includes(o);
    const next = on ? value.filter((v) => v !== o) : filter.many ? [...value, o] : [o];
    onChange(next.length ? next : null);
  };
  return (
    <div role="group" aria-labelledby={id} data-list-filter={filter.id} className="grid gap-1">
      <span id={id} className="text-xs text-text-2">
        {filter.name}
        {filter.many ? ", one or more" : ""}
      </span>
      {filter.options.length > MANY ? (
        <input type="search" aria-label={`Find a ${filter.name.toLowerCase()}`} placeholder={`Type to find one of ${filter.options.length}`} value={find} onChange={(e) => setFind(e.currentTarget.value)} className="rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm text-text" />
      ) : null}
      <div className="flex max-h-[calc(var(--wx-space-7)*4)] flex-wrap gap-1 overflow-y-auto pointer-coarse:gap-2">
        {shown.map((o) => (
          <button key={o.id} type="button" aria-pressed={value.includes(o.id)} onClick={() => pick(o.id)} className={cx(PICK, value.includes(o.id) ? "border-text bg-text text-bg" : "border-border-2 bg-surface text-text hover:bg-bg-2")}>
            <span className="block truncate">{o.name}</span>
          </button>
        ))}
        {shown.length ? null : <span className="text-sm text-text-2">None by that name.</span>}
      </div>
    </div>
  );
}

/** A first day and a last day. Each is set as it is picked, and each may be left open. */
function Days({ filter, value, onChange }: { filter: ListFilter; value: DayRange | undefined; onChange: (v: DayRange | null) => void }) {
  const id = useId();
  const day = (which: "from" | "to", label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <span className="min-w-[calc(var(--wx-space-6)+var(--wx-space-1))]">{label}</span>
      <input
        type="date"
        data-day={which}
        value={value?.[which] ?? ""}
        min={which === "to" ? value?.from : undefined}
        max={which === "from" ? value?.to : undefined}
        onChange={(e) => {
          const picked = e.currentTarget.value || undefined;
          const from = which === "from" ? picked : value?.from;
          const to = which === "to" ? picked : value?.to;
          onChange(from || to ? { ...(from ? { from } : {}), ...(to ? { to } : {}) } : null);
        }}
        className="rounded-sm border border-border-2 bg-surface px-2 py-px text-sm text-text"
      />
    </label>
  );
  return (
    <div role="group" aria-labelledby={id} data-list-filter={filter.id} className="grid gap-1">
      <span id={id} className="text-xs text-text-2">
        {filter.name}
      </span>
      <div className="flex flex-wrap gap-2">
        {day("from", "From")}
        {day("to", "To")}
      </div>
    </div>
  );
}

/** The list's own part of the filter icon's menu: each filter the app gave, the sort, and the group. */
export function ListMenu({ store, onSet }: { store: ListStore; onSet: (set: ListSet) => void }) {
  const n = useList(store);
  const page = n.page;
  if (!page) return null;
  const set = setShown(n);
  const on = partsOf(set, page);
  const first = page.sorts?.[0]?.id ?? "";
  // Step 2.33: the app's own order is a sort too. The line said that nothing was sorted, right under it.
  const sort = page.sorts?.find((s) => s.id === (set.sort ?? first))?.name;
  const none = [page.filters?.length || !sort ? "No filter is on." : "", sort ? `Sort: ${sort}.` : ""].filter(Boolean).join(" ");
  return (
    <>
      {(page.filters ?? []).map((f) => {
        const v = set.filters?.[f.id];
        return "options" in f ? (
          <Picks key={f.id} filter={f} value={Array.isArray(v) ? v : []} onChange={(next) => onSet(withFilter(set, f.id, next))} />
        ) : (
          <Days key={f.id} filter={f} value={Array.isArray(v) ? undefined : v} onChange={(next) => onSet(withFilter(set, f.id, next))} />
        );
      })}
      {(page.sorts?.length ?? 0) > 1 ? <SettingsChoice label="Sort" value={set.sort ?? first} options={page.sorts ?? []} onChange={(s) => onSet(withSort(set, s === first ? null : s))} /> : null}
      {page.groups?.length ? <SettingsChoice label="Group" value={set.group ?? ""} options={[{ id: "", name: "No groups" }, ...page.groups]} onChange={(g) => onSet(withGroup(set, g || null))} /> : null}
      <p data-filter-on="" className="m-0 flex items-baseline gap-2 text-sm text-text-2">
        <span className="min-w-0 flex-1 wrap-anywhere">{on.length ? `On: ${on.map((p) => p.words).join(". ")}.` : none}</span>
        {on.length ? (
          <button type="button" data-filter-clear="" onClick={() => onSet({})} className="wx-btn text-text underline">
            Clear
          </button>
        ) : null}
      </p>
    </>
  );
}

/* What stands over the list. */

const shownWords = (n: ListNow): string => {
  const page = n.page;
  if (!page) return "";
  if (page.parts) return `${amount(page.count)} in ${whole.format(page.parts.length)} ${page.parts.length === 1 ? "group" : "groups"}`;
  const here = n.whole?.rows.length ?? 0;
  if (!here) return "";
  // Step 2.33: with a filter on, the count is of what fits it, and "All 2 shown" read as the whole list.
  const all = Object.keys(page.used.filters ?? {}).length ? `All ${whole.format(here)} that fit are shown` : `All ${whole.format(here)} shown`;
  return here === page.count ? all : typeof page.count === "number" ? `${whole.format(here)} of ${whole.format(page.count)} shown` : `${whole.format(here)} shown, of ${amount(page.count)}`;
};
/** Step 2.32: a person came back to a place that is not here. It says how far they had read, and what is here now. */
const shortWords = (s: Short): string =>
  `You had read ${whole.format(s.had)} rows. ${s.failed ? `${whole.format(s.here)} are here. The rest could not be read.` : `The list is shorter now, and ${whole.format(s.here)} are here.`}`;
const newsWords = (w: News): string => {
  const parts = [...(w.added ? [`${whole.format(w.added)} new`] : []), ...(w.gone ? [`${whole.format(w.gone)} no longer here`] : []), ...(w.groups ? ["other groups"] : [])];
  return parts.length ? parts.join(", ") : "The order changed";
};

function Head({ n, store, onSet }: { n: ListNow; store: ListStore; onSet: (set: ListSet) => void }) {
  const page = n.page;
  const rows = rowsShown(n);
  const can = rows.filter((r) => opensRecord(r.opens));
  const every = can.length > 0 && can.slice(0, MOST_TICKED).every((r) => n.ticked.has(r.id));
  const some = !every && can.some((r) => n.ticked.has(r.id));
  const parts = page ? partsOf(setShown(n), page) : [];
  const unused = page && !n.busy && !n.failed ? notUsed(n.asked, page) : [];
  const take = () => {
    const first = store.take();
    // The rows are drawn in the next frame.
    if (first) requestAnimationFrame(() => document.querySelector(`[data-list-row="${CSS.escape(first)}"]`)?.scrollIntoView({ block: "nearest" }));
  };
  return (
    <div data-list-head="" className="grid min-w-0 flex-1 gap-2">
      <div className="flex min-h-6 min-w-0 items-center gap-3 text-sm">
        {page?.many && can.length ? (
          // Its box stands over the rows' boxes, which start inside the list's own edge.
          <label className="flex shrink-0 items-center gap-2 pl-[calc(var(--wx-space-3)+var(--wx-line))]">
            <input
              type="checkbox"
              data-tick-all=""
              ref={(box) => {
                if (box) box.indeterminate = some;
              }}
              checked={every}
              onChange={() => store.tick(can, !every)}
              className="size-4 accent-text"
            />
            {can.length > MOST_TICKED ? `Tick the first ${MOST_TICKED}` : "Tick all shown"}
          </label>
        ) : null}
        <p aria-live="polite" data-list-count="" className={cx("m-0 min-w-0 truncate text-text-2", n.news && "@max-wide:sr-only")}>
          {n.busy && page ? "Reading the list" : shownWords(n)}
        </p>
        {n.news ? (
          <Button data-list-news="" onClick={take} className="shrink-0 py-0">
            {newsWords(n.news)}. {n.news.added ? "Show them" : "Show it as it is"}
          </Button>
        ) : null}
        <span className="ml-auto" />
        {rows.some((r) => saidTwoWays(r.line, r.detail)) ? <BasicOrDetail of="the rows" className="shrink-0" /> : null}
        <FilterDoorButton />
      </div>
      {parts.length ? (
        <ul aria-label="What is set" className="m-0 flex list-none flex-wrap gap-1 p-0">
          {parts.map((p) => (
            <li key={p.id} data-list-set={p.id} className="flex max-w-full items-center rounded-full border border-border-2 bg-surface pl-3 text-sm">
              <span className="min-w-0 truncate">{p.words}</span>
              <button type="button" aria-label={`Take off ${p.words}`} onClick={() => onSet(p.without)} className="wx-btn grid size-6 shrink-0 place-items-center rounded-full text-text-2 hover:text-text">
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {n.short ? (
        <p role="status" data-list-short="" className="m-0 text-sm text-attn wrap-anywhere">
          {shortWords(n.short)}
        </p>
      ) : null}
      {unused.length ? (
        <p role="status" data-list-unused="" className="m-0 text-sm text-attn wrap-anywhere">
          Not used here: {unused.join(", ")}. The list shows what is set above, and no more.
        </p>
      ) : null}
      {page?.used.group !== undefined && !page.parts && rows.length ? (
        <p data-list-among="" className="m-0 text-sm text-text-2">
          These are the groups among the {whole.format(rows.length)} rows shown. The next rows may add to them.
        </p>
      ) : null}
    </div>
  );
}

/* The rows. */

type RowProps = { r: ListRow; many: boolean; ticked: boolean; gone: boolean; store: ListStore; onOpen: (r: Ref, from?: DOMRect) => void };
/**
 * One row. Its shade covers all of it, and its right hand words line up with every other row's. On a narrow stage they go under the name.
 */
function Row({ r, many, ticked, gone, store, onOpen }: RowProps) {
  const of = recordOpened(r.opens);
  const line = readAs(useReads(), r.line, r.detail);
  const named = `${r.label}${line ? `, ${line}` : ""}`;
  return (
    <li data-list-row={r.id} data-ticked={ticked ? "" : undefined} className={cx("relative col-span-full grid grid-cols-subgrid items-center border-b border-border last:border-b-0 hover:bg-bg-2", ticked && "bg-bg-2")}>
      {many && of ? (
        <label className="grid h-full min-w-6 cursor-pointer items-center justify-items-start pl-3 pointer-coarse:min-w-[calc(var(--wx-space-6)+var(--wx-space-3))]">
          <input type="checkbox" data-tick="" aria-label={`Tick ${named}`} checked={ticked} onChange={() => store.tick([r], !ticked)} className="size-4 accent-text" />
        </label>
      ) : (
        <span />
      )}
      {/* Step 2.44: on a narrow stage the row holds the space at its left, so words that wrap under the stage start where the name does. */}
      <RowOpens opens={r.opens} says={`${named}: ${r.value}`} plain onOpen={onOpen} className="wx-ring-in col-span-3 grid grid-cols-subgrid items-baseline py-2 @max-wide:flex @max-wide:flex-wrap @max-wide:gap-x-2 @max-wide:pl-3">
        <span data-list-name="" className="min-w-0 pr-7 pl-3 @max-wide:basis-full @max-wide:pr-3 @max-wide:pl-0">
          <span className="line-clamp-2 wrap-anywhere">{r.label}</span>
          {line ? <span className="block text-xs text-text-2 wrap-anywhere">{line}</span> : null}
          {gone ? <span data-list-gone="" className="block text-xs text-attn">No longer in this list</span> : null}
        </span>
        <span className={r.stage ? "pr-3 @max-wide:pr-0" : "@max-wide:hidden"}>{r.stage ? <StageTag stage={r.stage} /> : null}</span>
        <RowValue data-list-value="" words={r.value} opens={r.opens} className="pr-3 text-text-2 @max-wide:grow @max-wide:text-xs" />
      </RowOpens>
      {/* Row S7e: pressing the speech mark opens the row's channel. It sits beside the row's own button. */}
      {of ? (
        <span className="flex items-center">
          <TalkMark of={of} className="mr-3" />
          <NoteMark of={of} />
        </span>
      ) : (
        <span />
      )}
    </li>
  );
}

/**
 * The columns every row shares: its tick, its name, where it stands, its value, and its marks. Step 2.55, Nate's pick on list-near: "Next to
 * each other". The name takes what it needs, up to half, so what it says stands beside it, and the room left over goes to the end.
 */
const COLUMNS = "grid grid-cols-[auto_fit-content(50%)_auto_minmax(0,1fr)_auto] text-sm @max-wide:grid-cols-[auto_minmax(0,1fr)_0_0_auto]";
const ROWS = "col-span-full m-0 grid list-none grid-cols-subgrid p-0";
type Draws = { n: ListNow; store: ListStore; acts: ListActs; onOpen: RowProps["onOpen"] };
const Rows = ({ rows, n, store, onOpen, label }: Omit<Draws, "acts"> & { rows: readonly ListRow[]; label?: string }) => (
  <ul aria-label={label} className={ROWS}>
    {rows.map((r) => (
      <Row key={r.id} r={r} many={!!n.page?.many} ticked={n.ticked.has(r.id)} gone={n.gone.has(r.id)} store={store} onOpen={onOpen} />
    ))}
  </ul>
);

/** The way to the next rows, and what is said when they could not be read. */
function More({ s, more }: { s: Stretch; more: () => void }) {
  if (s.state === "failed")
    return (
      <div className="col-span-full p-3">
        <NotRead says="The next rows could not be read." again={more} />
      </div>
    );
  if (s.next === undefined && s.state !== "reading") return null;
  const left = typeof s.count === "number" ? Math.max(1, Math.min(PER, s.count - s.rows.length)) : PER;
  return (
    <div className="col-span-full p-2">
      <Button tone="quiet" data-list-more="" disabled={s.state === "reading"} onClick={more}>
        {s.state === "reading" ? "Reading" : `Show ${whole.format(left)} more`}
      </Button>
    </div>
  );
}

/* A whole group at once. Step 2.65, Nate's pick on pile-press, Dec 31: "A button beside the group's name". */

/**
 * What the button says: what it does, and to how many. The app gives the verb, and the number is the one beside the group's name. Where one
 * press does only so many, it says that, and not "all". Step 2.67: so it does for a count the app gives as "at least".
 */
export const allWords = (verb: string, c: Count, most = Number.POSITIVE_INFINITY): string => {
  const known = typeof c === "number";
  const n = known ? c : c.atLeast;
  if (n > most) return `${verb} the first ${most === 1 ? "one" : whole.format(most)} of ${amount(c)}`;
  if (known) return n === 1 ? `${verb} the only one` : `${verb} all ${whole.format(n)}`;
  return Number.isFinite(most) ? `${verb} up to ${whole.format(most)}` : `${verb} all, ${amount(c)}`;
};
/** Said in the form before the press, since it is about so many things at once. */
const AFTER: Record<Action["takeBack"]["way"], string> = { undo: "You can undo it after.", compensate: "It cannot be undone.", none: "It cannot be taken back." };
const UNDO: Action = { id: "wx-undo", verb: "Undo", effect: { reach: "nothing" }, takeBack: { way: "none" } };
/** The act a press for the rest does again. Outside the component, so both compilers leave it as written, row P6. */
const actionOf = (did: Did): Action => did.group?.action ?? UNDO;

/**
 * What the last act in this list did, where it was pressed, with Undo beside it, and with a press for the rest when the app does so many
 * at a time. Nate's pick on undo-stays, Dec 31: it stays until the next thing done in the list, or until they leave it.
 */
function DidLine({ did, left, acts, onRest }: { did: Did; left: number; acts: ListActs; onRest?: (() => Promise<Pressed>) | undefined }) {
  const at = useRef<HTMLDivElement>(null);
  const g = did.group;
  const p = usePress(undefined, [], (t: { action: Action }) => (t.action === UNDO || !onRest ? acts.undo(did) : onRest()));
  // What was pressed is gone once it is done. Without this the keyboard would start again from the top of the page.
  useEffect(() => {
    if (keyboardIsFree(at.current)) at.current?.focus({ preventScroll: true });
  }, [did]);
  const action = actionOf(did);
  const next = Math.min(left, g?.most ?? 0);
  const many = (g?.done ?? did.runs.reduce((n, r) => n + r.did, 0)) !== 1;
  const said = did.back ? (
    `Undone. ${many ? `${g ? `All ${whole.format(g.done)}` : "They"} are as they were before.` : "It is as it was before."}`
  ) : (
    <>
      {g && did.runs.length > 1 ? <b className="font-label">{g.done === g.of ? `All ${whole.format(g.of)} done. ` : `${whole.format(g.done)} of ${whole.format(g.of)} done. `}</b> : null}
      <Said s={did.says} />
      {left ? <b className="font-label">{` ${whole.format(left)} ${left === 1 ? "is" : "are"} left.`}</b> : null}
    </>
  );
  return (
    <div ref={at} tabIndex={-1} role="status" data-list-did={g ? "group" : "ticked"} className="grid gap-1 text-sm outline-none wrap-anywhere">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {did.part && !did.back ? <Notice kind="warning">{said}</Notice> : <span className={cx("min-w-0", did.back && "text-text-2")}>{said}</span>}
        {next && onRest ? (
          <Button data-list-rest="" disabled={p.busy} className="py-0" onClick={() => p.press({ action })}>
            {action.verb} the {next === left ? "last" : "next"} {next === 1 ? "one" : whole.format(next)}
          </Button>
        ) : null}
        {did.undo && !did.back ? (
          <Button tone="quiet" data-list-undo="" disabled={p.busy} className="py-0 underline" onClick={() => p.press({ action: UNDO })}>
            Undo
          </Button>
        ) : null}
      </div>
      {p.why ? <NotDone says={p.why} /> : null}
    </div>
  );
}

/** The acts that have a button now. Outside the component, row P6. */
const actsShown = (p: ListPart, did: Did | null | undefined, left: number): readonly Action[] => (p.acts ?? []).filter((a) => !(did?.group && left && did.group.most && did.group.action.id === a.id));

/** A group's own acts: a button for each, and the form of the one being filled in. What it did is said under the group's name. */
function useGroupActs(n: ListNow, p: ListPart, acts: ListActs): { beside: ReactNode; under: ReactNode } {
  const page = n.page;
  const on = groupRef(acts.on, page?.used.group ?? "", p);
  const did = didTo(n, p.id);
  const left = did ? leftOf(did, page?.parts?.find((x) => x.id === p.id)) : 0;
  // The press for the rest says the same, with the right number, so the group's own button for that act waits until it is done.
  const shown = actsShown(p, did, left);
  const asks = acts.groupAsks(on);
  const calls = shown.map((bare) => ({ bare, action: { ...bare, verb: allWords(bare.verb, p.count, p.atOnce) } }));
  const press = usePress(on, calls, (t, inputs) => (page ? acts.actOnGroup(groupOf(page, p), t.bare, inputs, false) : Promise.resolve(null)), !!asks);
  const row = useRef<HTMLDivElement>(null);
  const was = useRef(false);
  // The one being filled in, as it reads now: a group may grow while a person types, and the button says how many it will do.
  const filling = calls.find((t) => t.action.id === press.filling?.action.id);
  // A form that was put away gives the keyboard back to the button that opened it.
  useEffect(() => {
    if (was.current && !filling && keyboardIsFree(row.current)) row.current?.querySelector("button")?.focus();
    was.current = !!filling;
  }, [filling]);
  const g = did?.group;
  const rest = did && g && page ? () => acts.actOnGroup(groupOf(page, p, did.runs.at(-1)?.id), g.action, g.inputs, true) : undefined;
  const beside =
    calls.length && p.count !== 0 && !filling ? (
      <div ref={row} data-group-acts={p.id} className="ml-auto flex flex-wrap justify-end gap-2">
        {calls.map((t) => (
          <Button key={t.action.id} disabled={press.busy || !!asks} className="py-0" onClick={() => press.press(t)}>
            {t.action.verb}
          </Button>
        ))}
      </div>
    ) : null;
  const under =
    did || asks || filling || press.why ? (
      <div data-group-said={p.id} className="grid gap-2">
        {did ? <DidLine key={did.runs[0]?.id} did={did} left={left} acts={acts} onRest={rest} /> : null}
        {asks ? (
          <div role="status" data-asks-first="" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-2 wrap-anywhere">
            <span className="min-w-0">
              <Said s={asks} />
            </span>
            <Button data-list-to-work="" className="py-0" onClick={acts.toWork}>
              Open the work
            </Button>
          </div>
        ) : null}
        {filling ? <ActionForm key={filling.action.id} action={filling.action} on={on} busy={press.busy} opened={press.opened} after={AFTER[filling.action.takeBack.way]} onSend={press.fill} onClose={press.close} /> : null}
        {press.why ? <NotDone says={press.why} /> : null}
      </div>
    ) : null;
  return { beside, under };
}

const headWords = "col-span-full border-b border-border bg-bg-2 px-3 py-1 text-sm";
/** One group the app counted. It shows folded, and one that is opened asks for its rows. Planning's change C2. */
function Part({ p, ...d }: Draws & { p: ListPart }) {
  const s = d.n.parts[p.id];
  const words = `${p.name}, ${amount(s?.state === "here" ? s.count : p.count)}`;
  const { beside, under } = useGroupActs(d.n, p, d.acts);
  // A person emptied it. Its name stays while what they did is said under it, and there is nothing in it to open.
  if (p.count === 0 && under)
    return (
      <section aria-label={p.name} data-list-part={p.id} className="col-span-full grid gap-2 border-b border-border px-3 py-2 text-sm last:border-b-0">
        <span className="text-text-2">{p.name}, none left</span>
        {under}
      </section>
    );
  return (
    <section aria-label={p.name} data-list-part={p.id} className="col-span-full border-b border-border px-3 py-2 last:border-b-0">
      <Fold label={words} openLabel={words} open={d.n.open.includes(p.id)} onOpenChange={() => d.store.fold(p.id)} beside={beside} under={under}>
        {s ? (
          <div className={cx("-mx-3 border-t border-border", COLUMNS)}>
            <Rows {...d} rows={s.rows} label={p.name} />
            <More s={s} more={() => void d.store.more(p.id)} />
          </div>
        ) : null}
      </Fold>
    </section>
  );
}

/** The groups among the rows that are here, by the name each row gives, when the app did not count them. */
const amongRows = (rows: readonly ListRow[]) => {
  const by = new Map<string, { id: string; name: string; rows: ListRow[] }>();
  for (const r of rows) {
    const id = r.under?.id ?? "";
    const had = by.get(id);
    if (had) had.rows.push(r);
    else by.set(id, { id, name: r.under?.name ?? "In no group", rows: [r] });
  }
  return [...by.values()];
};
function Body(d: Draws) {
  const { n, store } = d;
  const page = n.page;
  const s = n.whole;
  if (!page || !s) return null;
  if (page.parts) return partsShown(n).map((p) => <Part key={p.id} p={p} {...d} />);
  return (
    <>
      {page.used.group !== undefined ? (
        amongRows(s.rows).map((g) => (
          <section key={g.id} aria-label={g.name} data-list-under={g.id} className="col-span-full grid grid-cols-subgrid">
            <h3 className={cx("m-0 font-label wrap-anywhere", headWords)}>
              {g.name}, {whole.format(g.rows.length)} shown
            </h3>
            <Rows {...d} rows={g.rows} />
          </section>
        ))
      ) : (
        <Rows {...d} rows={s.rows} />
      )}
      <More s={s} more={() => void store.more()} />
    </>
  );
}

/* What is ticked, and what can be done to it. */

export type ListActs = {
  /** The list, named as its place is, for what is typed in a form about it. */
  on: Ref;
  /** What can be done to every one of these. */
  actions: (on: readonly Ref[]) => Promise<Action[]>;
  act: (a: Action, on: readonly Ref[], inputs: Inputs) => Promise<Pressed>;
  /** What was asked for here and waits for a yes, and the way to it. */
  asks: Sentence | null;
  toWork: () => void;
  /** Step 2.65: do this to a whole group. `goesOn` is a press for the rest of one that was done in part. */
  actOnGroup: (g: Group, a: Action, inputs: Inputs, goesOn: boolean) => Promise<Pressed>;
  /** What was asked for on a whole group and waits for a yes. */
  groupAsks: (on: Ref) => Sentence | null;
  /** Step 2.65: takes back what the last act here did, and gives back why it could not, or null. */
  undo: (did: Did) => Promise<Pressed>;
};

/** What can be done to the ticked rows, read again whenever they change. Null while it is read. */
function useActions(on: readonly Ref[], read: ListActs["actions"]): Action[] | "failed" | null {
  const key = on.map(listKey).join("|");
  const [got, setGot] = useState<{ key: string; all: Action[] | "failed" } | null>(null);
  const latest = useRef({ on, read });
  useLayoutEffect(() => {
    latest.current = { on, read };
  });
  useEffect(() => {
    if (!key) return undefined;
    let here = true;
    const land = (all: Action[] | "failed") => (here ? setGot({ key, all }) : undefined);
    latest.current.read(latest.current.on).then(land, () => land("failed"));
    return () => {
      here = false;
    };
  }, [key]);
  return got?.key === key ? got.all : null;
}

function Ticked({ n, store, acts }: { n: ListNow; store: ListStore; acts: ListActs }) {
  const on = tickedRefs(n);
  const actions = useActions(on, acts.actions);
  const unsent = useUnsentPlaces();
  const { ticked } = n;
  const waiting = ticked.size ? null : unsent.find((p) => p.key.startsWith(formKey(acts.on, "")));
  // Step 2.65: what was done to a whole group is said in the group. Once the list is grouped another way, it is said here.
  const did = n.did && !(n.did.group && didTo(n, n.did.group.is.part.id)) ? n.did : null;
  const inGroup = unsent.find((p) => p.key.startsWith(formKey({ ...acts.on, id: `${acts.on.id}${IN_LIST}` }, "").slice(0, -1)) && !partsShown(n).some((g) => p.key.startsWith(formKey(groupRef(acts.on, n.page?.used.group ?? "", g), ""))));
  if (!ticked.size && !did && !waiting && !inGroup) return null;
  const here = new Set(rowsShown(n).map((r) => r.id));
  const away = [...ticked.keys()].filter((id) => !here.has(id)).length;
  const all = whole.format(ticked.size);
  return (
    <section aria-label="Ticked rows" data-list-ticked={ticked.size} className="grid max-h-[50cqh] gap-2 overflow-y-auto rounded-lg border border-border-2 bg-surface px-3 py-2 text-sm">
      {did ? <DidLine key={did.runs[0]?.id} did={did} left={0} acts={acts} /> : null}
      {ticked.size ? (
        <>
          <div className="flex items-baseline gap-2">
            <p aria-live="polite" className="m-0 min-w-0 flex-1">
              <b className="font-label">{all} ticked</b>
              {away ? `, ${whole.format(away)} not shown here` : ""}
              {ticked.size >= MOST_TICKED ? ". That is the most at once." : ""}
            </p>
            <Button tone="quiet" edge="end" data-list-untick="" className="shrink-0 py-0" onClick={store.clear}>
              Untick all
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actions === "failed" ? <span className="text-attn">What can be done to these could not be read. Tick or untick a row to ask again.</span> : actions && !actions.length ? <span className="text-text-2">Nothing can be done to all of these at once.</span> : null}
            {Array.isArray(actions) ? <RecordActions on={acts.on} actions={actions} act={(a, inputs) => acts.act(a, on, inputs)} asks={acts.asks} /> : null}
            {acts.asks ? (
              <Button tone="quiet" data-list-to-work="" onClick={acts.toWork}>
                Open the work
              </Button>
            ) : null}
          </div>
          <Fold label={ticked.size === 1 ? "Show the one ticked" : `Show the ${all} ticked`} openLabel="Hide them">
            <ul className="m-0 grid list-none gap-px p-0">
              {[...ticked.values()].map((r) => (
                <li key={r.id} data-ticked-row={r.id} className="flex items-baseline gap-2">
                  <button type="button" aria-label={`Untick ${r.label}`} onClick={() => store.tick([r], false)} className="wx-btn grid size-6 shrink-0 place-items-center rounded-full text-text-2 hover:text-text">
                    ×
                  </button>
                  <span className="min-w-0 wrap-anywhere">
                    {r.label}
                    <span className="text-text-2">
                      , {r.line ? `${r.line}, ` : ""}
                      {r.value}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Fold>
        </>
      ) : null}
      {inGroup ? (
        <p data-list-kept-words="" className="m-0 text-text-2 wrap-anywhere">
          Your words for {inGroup.ref?.label ?? "a group"} are kept. They are back when the list shows that group.
        </p>
      ) : null}
      {waiting ? (
        <p data-list-kept-words="" className="m-0 text-text-2 wrap-anywhere">
          Your words for {waiting.ref?.label ?? "these"} are kept. Tick the rows they are for.
        </p>
      ) : null}
    </section>
  );
}

/** A list on the stage. */
export function LongList({ store, empty, acts, onSet, onOpen }: { store: ListStore; empty: string; acts: ListActs; onSet: (set: ListSet) => void; onOpen: (r: Ref, from?: DOMRect) => void }) {
  const n = useList(store);
  const box = useRef<HTMLDivElement>(null);
  const ready = !!n.page && !n.busy;
  // Row S20: a place comes back as it was left, and its list where it was read to.
  useLayoutEffect(() => {
    if (!ready) return;
    const to = store.takeScroll();
    const region = to ? box.current?.closest("[data-scroll-region]") : null;
    if (region) region.scrollTop = to;
  }, [store, ready, n.of]);
  const page = n.page;
  const none = page && !(page.parts ? partsShown(n).length : n.whole?.rows.length);
  const on = page ? partsOf(setShown(n), page) : [];
  const failed: ReactNode = n.failed ? (
    <div className="p-3">
      <NotRead says={page ? "The list could not be read as it is set now. These rows are from before." : "This list could not be read."} again={store.retry} />
    </div>
  ) : null;
  return (
    <CollectionFrame
      filters={page && (n.long || n.news) ? <Head n={n} store={store} onSet={onSet} /> : undefined}
      foot={<Ticked n={n} store={store} acts={acts} />}
      list={
        <div ref={box} data-long-list="" aria-busy={n.busy} className="min-w-0">
          {failed}
          {/* What is on the screen while a new set is out is of the set before, so nothing there can be pressed. */}
          <div inert={!!page && (n.busy || n.failed)} data-list-old={page && (n.busy || n.failed) ? "" : undefined} className={cx(COLUMNS, page && (n.busy || n.failed) && "opacity-50")}>
            {none && !n.busy && !n.failed ? (
              on.length ? (
                <div data-list-none="" className="col-span-full flex flex-wrap items-baseline gap-2 px-3 py-2 text-text-2">
                  Nothing in this list fits what is set.
                  <button type="button" onClick={() => onSet({})} className="wx-btn text-text underline">
                    Clear
                  </button>
                </div>
              ) : (
                <p data-list-empty="" className="col-span-full m-0 px-3 py-2 text-text-2">
                  {empty}
                </p>
              )
            ) : (
              <Body n={n} store={store} acts={acts} onOpen={onOpen} />
            )}
          </div>
        </div>
      }
    />
  );
}

