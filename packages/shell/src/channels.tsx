import type { Heard, Ref } from "@wxbase/contracts";
import { Button, cx } from "@wxbase/ui";
import { useState } from "react";
import { CollectionFrame } from "./layouts";
import { moreRef } from "./more-right";
import { Sentences } from "./sentences";
import { OnStrip, useStripSlot } from "./strip";
import { TalkMark } from "./talk";

// The Channels place, row S7e, step 1.18. Nate's pick on Dec 5: "In its record's float and full record, and a Channels
// place with the tree beside it". It is a Collection, one of the five layouts. Its list is the talk a person can see:
// each record's channel with lines, and each thread they are in, the newest first. Each one opens as its float. The
// tree beside it is the app's records, the top record first, so a channel with no talk yet is one press away too.

export type TalkFilter = "all" | "unread" | "threads" | "channels";
type Filter = TalkFilter;
/** Channels' four filters. On a phone they are its strip, and the filter icon's menu holds them too, step 1.24. */
export const talkFilters: readonly { id: TalkFilter; words: string }[] = [
  { id: "all", words: "All" },
  { id: "unread", words: "Not read" },
  { id: "threads", words: "Threads" },
  { id: "channels", words: "Channels" },
];

const when = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
type Talked = Heard["talk"][number];
const isThread = (r: Ref) => r.type === "thread";
const keep = (f: Filter) => (t: Talked) => f === "all" || (f === "unread" ? t.unread : f === "threads" ? isThread(t.on) : !isThread(t.on));
const names = (all: readonly string[]) => (all.length < 3 ? all.join(" and ") : `${all.slice(0, -1).join(", ")}, and ${all.at(-1)}`);

/** What a row says under its name: what a thread is about and who is in it, or that a record is gone. Then its newest line's time. */
function lineOf(t: Talked, heard: Heard, me: string): string {
  const last = `Newest line ${when.format(new Date(t.last))}.`;
  if (!isThread(t.on)) return `${t.gone ? "Its record is gone. " : t.on.type === "top" ? "The top record. " : ""}${last}`;
  const th = heard.threads.find((x) => x.id === t.on.id);
  if (!th) return last;
  const others = th.people.filter((p) => p.id !== me).map((p) => p.name);
  return `A thread about ${names(th.about.map((r) => r.label))}. With ${names(others)}. ${last}`;
}

/** One row: what it is, then a line under it. Its speech mark sits beside its button, as on every row. */
function Row({ r, line, open, data }: { r: Ref; line: string; open: (r: Ref, from: DOMRect) => void; data: string }) {
  return (
    <li data-talk-row={data} className="relative flex items-center border-b border-border last:border-b-0">
      <button type="button" onClick={(e) => open(r, e.currentTarget.getBoundingClientRect())} className="wx-btn grid min-w-0 flex-1 gap-px px-3 py-2 text-left hover:bg-bg-2">
        <span className="truncate">{r.label}</span>
        <span className="text-xs text-text-2 wrap-anywhere">{line}</span>
      </button>
      <TalkMark of={r} className="mr-3" />
    </li>
  );
}

/**
 * The Channels place. heard: what this person has heard about. tree: the top record and the app's records. open: opens
 * a channel or a thread as its float.
 */
export function ChannelsPlace({
  heard,
  me,
  tree,
  open,
  filter: given,
  onFilter,
}: {
  heard: Heard | null;
  me: string;
  tree: { top: Ref; records: readonly Ref[] };
  open: (r: Ref, from: DOMRect) => void;
  /** Which filter is on, when the page keeps it, so the filter icon's menu shows the same one. */
  filter?: TalkFilter | undefined;
  onFilter?: ((f: TalkFilter) => void) | undefined;
}) {
  const [own, setOwn] = useState<Filter>("all");
  const filter = given ?? own;
  const setFilter = (f: Filter) => {
    setOwn(f);
    onFilter?.(f);
  };
  // Step 1.24: on a phone the four filters are the strip, as pills. Elsewhere they sit above the list, as before.
  const slot = useStripSlot();
  if (!heard) return <p className="m-0 text-text-2">Reading the talk.</p>;
  const talk = [...heard.talk].sort((a, b) => Date.parse(b.last) - Date.parse(a.last));
  const shown = talk.filter(keep(filter));
  const empty = filter === "unread" ? "Nothing new. You have read it all." : filter === "threads" ? "You are in no thread yet. A thread starts from the tray." : "No talk yet.";
  const buttons = talkFilters.map((f) => (
    <Button key={f.id} tone={filter === f.id ? "plain" : "quiet"} aria-pressed={filter === f.id} data-talk-filter={f.id} onClick={() => setFilter(f.id)}>
      {f.words}
    </Button>
  ));
  return (
    <>
    {slot ? (
      <OnStrip>
        <div ref={moreRef} role="group" aria-label="What Channels shows" data-strip-filters="" className="flex h-[calc(var(--wx-space-6)+var(--wx-space-2)+var(--wx-line))] items-center gap-2 overflow-x-auto border-b border-border px-3 [scrollbar-width:none]">
          {talkFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              data-talk-filter={f.id}
              onClick={() => setFilter(f.id)}
              className={cx("wx-btn shrink-0 rounded-full border px-3 py-px text-sm whitespace-nowrap max-desk:min-h-[var(--wx-press-area)]", filter === f.id ? "border-text bg-text text-bg" : "border-border-2 text-text-2 hover:text-text")}
            >
              {f.words}
            </button>
          ))}
        </div>
      </OnStrip>
    ) : null}
    <CollectionFrame
      {...(slot ? {} : { filters: buttons })}
      side={
        <nav aria-label="Records and their channels" data-channel-tree="" className="grid gap-px">
          <h2 className="m-0 mb-1 px-2 text-xs font-label text-text-2">Records</h2>
          <ul className="m-0 grid list-none p-0 text-sm">
            {[tree.top, ...tree.records].map((r, i) => (
              <li key={`${r.type}/${r.id}`} data-tree-row={`${r.type}/${r.id}`} className="flex items-center">
                <button type="button" onClick={(e) => open(r, e.currentTarget.getBoundingClientRect())} className={`wx-btn min-w-0 flex-1 rounded-sm py-1 pr-2 text-left hover:bg-bg-2 ${i ? "pl-5" : "pl-2 font-label"}`}>
                  <span className="block truncate">{r.label}</span>
                </button>
                <TalkMark of={r} className="mr-2" />
              </li>
            ))}
          </ul>
        </nav>
      }
      list={
        shown.length ? (
          <ul aria-label="Talk you can see, the newest first" data-talk-list="" className="m-0 grid list-none p-0 text-sm">
            {shown.map((t) => (
              <Row key={`${t.on.type}/${t.on.id}`} r={t.on} line={lineOf(t, heard, me)} open={open} data={`${t.on.type}/${t.on.id}`} />
            ))}
          </ul>
        ) : (
          <p className="m-0 p-3 text-sm text-text-2"><Sentences words={empty} /></p>
        )
      }
    />
    </>
  );
}
