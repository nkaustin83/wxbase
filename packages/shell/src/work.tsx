import { around, type Change, type EffectState, isAddress, type Evidence, type HistoryEntry, type Output, type ProgressEvent, type Proposal, type Ref, type Result, type Run, type Sentence, type Snapshot, textOf, type WorkState } from "@wxbase/contracts";
import { Button, cx, FloatFrame, Notice, Tag } from "@wxbase/ui";
import { type ReactNode, useState } from "react";
import { NotDone } from "./form";
import { LongWords } from "./long";
import { Said } from "./mention";
import { useNoOne } from "./no-one";
import { Sentences, Whole } from "./sentences";
import { opensRef } from "./opens";
import { useOutside } from "./outside";
import { BasicOrDetail, readAs, type Reads, saidTwoWays, useReads } from "./reads";
import { RunTime, useRunPast } from "./run-past";

// The work pane. Step 1.9. Row W2: three lists, Progress, Outputs, and Used. Then the proposal, the effect, and the trail.
// Row A3: a proposal shows what changes, what it causes, and how to take it back. Row A4: where the work is, and what
// really happened, side by side and never in one word. Row W1: an output's start and finish, blown up in place.

export const stageWords: Record<Run["stage"], string> = {
  queued: "Queued",
  working: "Working",
  "needs-you": "Needs you",
  stuck: "Stuck",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};
/** Where a piece of work stands, as every part of the page shows it: a run, and from step 2.20 a row of a list. Row A14. */
export function StageTag({ stage }: { stage: Run["stage"] }) {
  return <Tag tone={stage === "failed" ? "failure" : stage === "needs-you" || stage === "stuck" ? "caution" : stage === "done" ? "good" : "plain"}>{stageWords[stage]}</Tag>;
}
const effectWords: Record<EffectState, string> = {
  none: "Nothing has happened yet.",
  pending: "It has left. Nobody has confirmed it arrived.",
  happened: "It happened.",
  partly: "Part of it happened.",
  failed: "It did not happen.",
  undone: "It was taken back.",
};
const workWords: Record<WorkState, string> = { draft: "A draft", ready: "Ready", finished: "Finished" };

/**
 * One event, said as a sentence or two: its stage, unless its words already start with it, then how far along.
 * Row S21: a record it names stays a mention. Step 2.49: in the way this person reads.
 */
export function eventLine(e: ProgressEvent, way: Reads = "basic"): Sentence {
  const stage = stageWords[e.stage];
  const says = readAs(way, e.says, e.detail);
  const text = textOf(says);
  const end = /[.!?]$/.test(text) ? "" : ".";
  const head = text.startsWith(stage) ? "" : `${stage}. `;
  const far = e.partial ? ` ${e.partial.done} of ${e.partial.total ?? "all"} done${e.partial.failed ? `, ${e.partial.failed} failed` : ""}.` : "";
  return around(head, says, `${end}${far}`);
}
const when = (iso: string) => new Date(iso).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/**
 * Step 1.60, Lines' door 22: a link out, to a web page, in a new tab. Row A5: an outside address is the fallback. The
 * address is checked again as it is drawn, so words that are not a web page, like a script, stay words. Step 2.20: an app in a
 * desktop window may open it its own way.
 */
export function OutsideLink({ address, label }: { address: string; label: string }) {
  const out = useOutside(address);
  if (!isAddress(address)) return <span className="wrap-anywhere">{label}</span>;
  return (
    <a href={address} target="_blank" rel="noopener noreferrer" onClick={out.onClick} aria-label={`${label}, ${out.says}`} data-outside="" className="wx-opens wrap-anywhere hover:text-text">
      {label}
    </a>
  );
}

type LinkOut = Extract<Snapshot, { kind: "link" }>;
/** An output's links out, its finish first, each address once. In the list they sit under its button, not inside it. */
const linksOf = (o: Output): LinkOut[] => [o.finish, o.start].filter((s): s is LinkOut => s.kind === "link").filter((s, i, all) => all.findIndex((t) => t.address === s.address) === i);

/**
 * How a piece of work looked at one moment. Small, it is drawn inside the output's button, so a link out shows its words
 * there, and the link itself under the button. Large, in the blow-up, the link is drawn where it is.
 */
export function SnapshotView({ snapshot, large }: { snapshot: Snapshot; large: boolean }) {
  const size = large ? "text-sm" : "text-xs";
  if (snapshot.kind === "empty") return <p className={cx("m-0 text-text-2", size)}>{snapshot.says}</p>;
  // Step 2.23: opened, an output's words are drawn as a report is, with its lists, its code and its tables.
  if (snapshot.kind === "text" && large) return <LongWords text={snapshot.text} />;
  if (snapshot.kind === "text") return <p className={cx("m-0 text-balance whitespace-pre-wrap wrap-anywhere", size, "line-clamp-3")}>{snapshot.text}</p>;
  if (snapshot.kind === "image") return <img src={snapshot.src} alt={snapshot.alt} className="block max-w-full" />;
  if (snapshot.kind === "link") return <p className={cx("m-0 wrap-anywhere", size)}>{large ? <OutsideLink address={snapshot.address} label={snapshot.label} /> : snapshot.label}</p>;
  return <p className={cx("m-0", size)}>{snapshot.name}</p>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <h3 className="m-0 text-sm font-label text-text-2">{title}</h3>
      {children}
    </section>
  );
}

/** How many changes show before a press. A yes to many is a yes to all of them, so the count is said and every one can be read. */
const FIRST_CHANGES = 5;
const whole = new Intl.NumberFormat("en");
/** What changes, with how many things it changes once that is more than show at first. Step 2.20, planning's change C5. */
const changesWords = (all: readonly Change[]): string => {
  const things = new Set(all.map((c) => `${c.record.app}/${c.record.type}/${c.record.id}`)).size;
  return all.length > FIRST_CHANGES ? `What changes, for ${whole.format(things)} things` : "What changes";
};
/** Each change, the first few of many, and a press that shows the rest. */
function Changes({ all, onOpen }: { all: readonly Change[]; onOpen: (r: Ref, from?: DOMRect) => void }) {
  const [every, setEvery] = useState(false);
  // One more than fits is shown and not counted: a press that shows one line takes as much room as the line.
  const few = !every && all.length > FIRST_CHANGES + 1;
  // Step 2.30: with more than one, what changes is on a line of its own under each name, so they read as a list.
  const own = all.length > 1 ? "block" : undefined;
  return (
    <>
      <ul className={cx("m-0 grid list-none gap-px p-0", every && "max-h-[calc(var(--wx-space-7)*8)] overflow-y-auto")}>
        {(few ? all.slice(0, FIRST_CHANGES) : all).map((c) => (
          <li key={`${c.record.app}/${c.record.type}/${c.record.id}/${c.field}`}>
            {/* Row S5: a change names a number, so it opens the record it changes. */}
            <button type="button" data-row="" ref={opensRef(c.record)} onClick={(e) => onOpen(c.record, e.currentTarget.getBoundingClientRect())} className="wx-btn text-left text-pretty wrap-anywhere hover:text-text">
              {/* Step 2.30: what changes goes to a line of its own where it does not fit, whole. It broke as "from 0" and "to 1." */}
              <span className="wx-opens">{c.record.label}</span>: <Whole className={own}>{`${c.field}, from ${c.from} to ${c.to}.`}</Whole>
            </button>
          </li>
        ))}
      </ul>
      {few ? (
        <Button tone="quiet" edge="start" data-changes-rest="" className="justify-self-start" onClick={() => setEvery(true)}>
          Show the other {whole.format(all.length - FIRST_CHANGES)}
        </Button>
      ) : null}
    </>
  );
}

/** A proposal, waiting for a person's yes. Its frame is the blue, one of the blue's uses, row L7. */
export function ProposalCard({ proposal, busy, onDecide, onOpen }: { proposal: Proposal; busy: boolean; onDecide: (yes: boolean) => void; onOpen: (r: Ref, from?: DOMRect) => void }) {
  const r = proposal.review;
  const block = proposal.causes.some((c) => c.level === "block");
  const takeBack = proposal.action.takeBack;
  const drafted = r.draftedBy.kind === "agent" ? `${r.draftedBy.name}, for ${r.draftedBy.actingFor}` : r.draftedBy.name;
  return (
    <section aria-label="A proposal" data-proposal={r.state} className="wx-proposal grid gap-2 rounded-lg border bg-surface px-3 py-2 text-sm">
      <h3 className="m-0 font-label wrap-anywhere">
        <Said s={proposal.says} />
      </h3>
      <p className="m-0 text-xs text-text-2" data-review="">
        <Sentences words={`Drafted by ${drafted}. ${r.state === "waiting" ? "It waits for a yes." : `${r.decidedBy.name} said ${r.state === "approved" ? "yes" : "no"}.`}`} />
      </p>
      <div className="grid gap-1" data-changes="">
        <b className="font-label">{changesWords(proposal.changes)}</b>
        <Changes key={proposal.id} all={proposal.changes} onOpen={onOpen} />
      </div>
      {proposal.causes.length ? (
        <div className="grid gap-1" data-causes="">
          <b className="font-label">What it causes</b>
          {proposal.causes.map((c) =>
            c.level === "block" ? (
              <Notice key={textOf(c.says)} kind="block" clears={c.clears}>
                <Said s={c.says} />
              </Notice>
            ) : c.level === "warn" ? (
              <Notice key={textOf(c.says)} kind="warning">
                <Said s={c.says} />
              </Notice>
            ) : (
              <p key={textOf(c.says)} className="m-0">
                <Said s={c.says} />
              </p>
            ),
          )}
        </div>
      ) : null}
      <p className="m-0" data-undo="">
        <b className="font-label">Undo. </b>
        <Sentences words={takeBack.way === "undo" ? takeBack.how : takeBack.way === "compensate" ? `It cannot be undone. ${takeBack.how}` : "It cannot be taken back."} />
      </p>
      {r.state === "waiting" ? (
        <div className="flex flex-wrap gap-2">
          <Button tone="primary" verb disabled={busy || block} onClick={() => onDecide(true)}>
            Do it
          </Button>
          <Button tone="quiet" disabled={busy} onClick={() => onDecide(false)}>
            Not this
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export type WorkPaneProps = {
  proposal: Proposal | null;
  /** Release 0.11.0: what the last answer on the person's own plan used, in words, while no other work is here. */
  plan?: string | undefined;
  /** Step 2.23: an answer is being written, so the pane does not say that nothing goes on. */
  writing?: boolean | undefined;
  busy: boolean;
  onDecide: (yes: boolean) => void;
  /** Step 2.22: why the last press here was not done, or null. */
  notDone?: Sentence | null | undefined;
  run: Run | null;
  events: readonly ProgressEvent[];
  result: Result | null;
  /** Step 1.90, row A4: what really happened. Null is not known, and then the pane says nothing of it. */
  effect: EffectState | null;
  /**
   * Step 2.46: whether the last ask came back in words alone. With no work in the pane, "Nothing has happened yet." read as if the answer
   * did not count.
   */
  answered?: boolean | undefined;
  outputs: readonly Output[];
  trail: readonly HistoryEntry[];
  /** Whether a trail line can still be taken back. */
  canUndo: (line: HistoryEntry) => boolean;
  onResume: () => void;
  onUndo: (line: HistoryEntry) => void;
  onOpenOutput: (o: Output) => void;
  onOpen: (r: Ref, from?: DOMRect) => void;
};

/** Where the work is, said apart from what really happened. Row A4. */
export function workOf(proposal: Proposal | null, run: Run | null): WorkState {
  if (!run) return proposal?.review.state === "waiting" ? "draft" : "ready";
  return run.stage === "done" || run.stage === "failed" || run.stage === "cancelled" ? "finished" : "ready";
}

/**
 * And in words. Step 2.32: while a run goes on, the run's own stage, in the base's one list of words, row A14. The pane said "Ready" of a
 * run that waited for the person, and of one that was stuck.
 */
export const workSaid = (proposal: Proposal | null, run: Run | null): string => {
  const work = workOf(proposal, run);
  return run && work === "ready" ? stageWords[run.stage] : workWords[work];
};

export function WorkPane(p: WorkPaneProps) {
  // Step 1.90, Lines' door 28, and row J5: "Unset is its own state. Never a zero and never a default." What happened, and
  // what it used, come with an act's own result. A run opened from the list has none, and the pane said "Nothing has
  // happened yet." and "Nothing used yet." of work that was done. What is not known is left out. So are its outputs, when it
  // names none, and its trail: a line on an app's trail need not name its run, so no line for this run is not "nothing".
  const used: Evidence[] | null = p.result ? p.result.evidence : p.run ? null : [];
  const made = !!p.outputs.length || !p.run || !!p.result;
  const way = useReads();
  const noOne = useNoOne();
  const trailed = !!p.trail.length || !p.run;
  const work = workOf(p.proposal, p.run);
  // Step 2.52: a run taken back in time. What stands under it is of now, and a past moment has nothing to press, so it waits.
  const past = useRunPast(p.run, p.events);
  const now = past.shown === null;
  const stage = now ? p.run?.stage : past.last?.stage;
  return (
    <div className="grid gap-4" data-work-pane="">
      {p.proposal ? <ProposalCard proposal={p.proposal} busy={p.busy} onDecide={p.onDecide} onOpen={p.onOpen} /> : null}
      {p.notDone ? <NotDone says={p.notDone} /> : null}

      <p className="m-0 grid gap-px text-sm text-pretty" data-work={work} data-effect={p.effect ?? undefined}>
        <span>
          <b className="font-label">Work. </b>
          {now || !stage ? workSaid(p.proposal, p.run) : stageWords[stage]}.
        </span>
        {p.effect ? (
          // What a run did is known of it now, and not of a moment in it.
          <span className={cx(!now && "invisible")}>
            <b className="font-label">What really happened. </b>
            {p.effect === "none" && p.answered && !p.proposal && !p.run ? "Only an answer. Nothing was changed." : effectWords[p.effect]}
          </span>
        ) : null}
      </p>

      <Section title="Progress">
        {p.run ? (
          <>
            <p className="m-0 flex flex-wrap items-center gap-2 text-sm">
              <StageTag stage={stage ?? p.run.stage} />
              <span className="min-w-0 wrap-anywhere">
                <Said s={p.run.title} />
              </span>
            </p>
            <ol className="m-0 grid list-none gap-px p-0 text-xs text-text-2" data-events="">
              {/* One that had not come yet keeps its room, so the handle under them never moves from under a hand. */}
              {p.events.map((e, i) => (
                <li key={e.seq} className={cx("wrap-anywhere", i >= past.count && "invisible")}>
                  {e.before ? (
                    <span data-event-lost="" className="my-1 block rounded-sm border border-dashed border-border-2 px-2 text-text-3">
                      <Sentences words={`Not kept. ${e.before.notKept}`} />
                    </span>
                  ) : null}
                  <Said s={eventLine(e, way)} />
                </li>
              ))}
            </ol>
            {p.events.some((e) => saidTwoWays(e.says, e.detail)) ? <BasicOrDetail of="what happened" /> : null}
            <RunTime key={p.run.id} past={past} />
            {now && p.run.trouble.trouble === "stale" ? <Notice kind="warning"><Sentences words={`It worked from a list last synced ${when(p.run.trouble.asOf)}. Check it before you act on it.`} /></Notice> : null}
            {now && p.run.trouble.trouble === "partly-failed" ? (
              <Notice kind="warning">
                <Sentences words={`${p.run.trouble.failed} failed. ${p.run.trouble.why} ${p.run.trouble.kept}`} />
              </Notice>
            ) : null}
            {now && p.run.trouble.trouble === "interrupted" && p.run.trouble.canResume ? (
              <div>
                <Button onClick={p.onResume} disabled={p.busy}>
                  Pick up where it stopped
                </Button>
              </div>
            ) : null}
            {now && p.result ? (
              <p className="m-0 text-sm" data-result="">
                <Said s={p.result.says} />
              </p>
            ) : null}
          </>
        ) : (
          <p className="m-0 text-sm text-text-2"><Sentences words={p.writing ? "An answer is being written. Nothing else is running." : noOne ? "Nothing is running. Act on a card, and it shows here." : "Nothing is running. Ask for something, or act on a card."} /></p>
        )}
      </Section>

      {made && now ? (
        <Section title="Outputs">
          {p.outputs.length ? (
            <ul className="m-0 grid list-none gap-2 p-0">
              {p.outputs.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => p.onOpenOutput(o)} aria-label={`Open ${o.title}, its start and its finish`} data-output={o.id} className="wx-btn grid w-full gap-1 rounded-sm border border-border bg-surface p-2 text-left hover:border-border-2">
                    <span className="text-sm font-label wrap-anywhere">{o.title}</span>
                    <span className="grid grid-cols-2 gap-2">
                      <span className="grid gap-px">
                        <span className="text-xs text-text-2">Start</span>
                        <SnapshotView snapshot={o.start} large={false} />
                      </span>
                      <span className="grid gap-px">
                        <span className="text-xs text-text-2">Finish</span>
                        <SnapshotView snapshot={o.finish} large={false} />
                      </span>
                    </span>
                  </button>
                  {linksOf(o).map((l) => (
                    <p key={l.address} className="m-0 mt-1 text-xs" data-output-link="">
                      <OutsideLink address={l.address} label={l.label} />
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-sm text-text-2">Nothing made yet.</p>
          )}
        </Section>
      ) : null}

      {used && now ? (
        <Section title="Used">
          {p.plan ? <p data-plan-used="" className="m-0 text-sm">{p.plan}</p> : null}
          {used.length ? (
            <ul className="m-0 grid list-none gap-1 p-0 text-sm" data-used="">
              {used.map((e, i) => (
                <li key={`${e.source}${i}`} className="wrap-anywhere">
                  {e.link && "record" in e.link ? (
                    <button type="button" ref={opensRef(e.link.record)} onClick={(ev) => e.link && "record" in e.link && p.onOpen(e.link.record, ev.currentTarget.getBoundingClientRect())} className="wx-btn wx-opens">
                      {e.source}
                    </button>
                  ) : e.link ? (
                    // Door 22, and row A5's "An outside address is the fallback": a link out, in a new tab.
                    <OutsideLink address={e.link.address} label={e.source} />
                  ) : (
                    e.source
                  )}
                  <span className="text-text-2">
                    , as of {when(e.asOf)}
                    {e.stale ? ". Stale" : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : p.plan ? null : (
            <p className="m-0 text-sm text-text-2">Nothing used yet.</p>
          )}
        </Section>
      ) : null}

      {trailed && now ? (
        <Section title="The trail">
          {p.trail.length ? (
            <ol className="m-0 grid list-none gap-1 p-0 text-sm" data-trail="">
              {[...p.trail].reverse().map((h) => (
                <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <span className="grid gap-px">
                    <span className="wrap-anywhere">
                      <Said s={h.did} />
                    </span>
                    <span className="text-xs text-text-2">
                      {h.who.name}, {when(h.at)}
                    </span>
                  </span>
                  {p.canUndo(h) ? (
                    <Button tone="quiet" edge="end" onClick={() => p.onUndo(h)} disabled={p.busy}>
                      Undo
                    </Button>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : (
            // Step 1.83, row W2: its three neighbors each said they were empty. The trail drew its name over nothing.
            <p className="m-0 text-sm text-text-2">Nothing on the trail yet.</p>
          )}
        </Section>
      ) : null}
    </div>
  );
}

/** An output blown up: its start and its finish, side by side, in a float that grows from what opened it. Row W1. */
export function OutputFloat({ output, onClose }: { output: Output; onClose: () => void }) {
  return (
    <FloatFrame crumb="Output" title={output.title} onClose={onClose} className="pointer-events-auto absolute top-4 right-4 w-[calc(100%-var(--wx-space-6))] max-w-[var(--wx-reading)] @max-wide:inset-x-0 @max-wide:top-auto @max-wide:right-auto @max-wide:bottom-0 @max-wide:w-full @max-wide:max-w-none @max-wide:rounded-b-none">
      <div className="grid gap-3 @wide:grid-cols-2" data-output-float="">
        <section aria-label="Start" className="grid content-start gap-1">
          <h3 className="m-0 text-xs font-label text-text-2">Start</h3>
          <SnapshotView snapshot={output.start} large />
        </section>
        <section aria-label="Finish" className="grid content-start gap-1">
          <h3 className="m-0 text-xs font-label text-text-2">Finish</h3>
          <SnapshotView snapshot={output.finish} large />
        </section>
      </div>
    </FloatFrame>
  );
}
