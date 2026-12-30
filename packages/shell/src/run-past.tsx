import type { ProgressEvent, Run } from "@wxbase/contracts";
import { Button } from "@wxbase/ui";
import { useState } from "react";
import { moments, saidAt, type Shown, upTo } from "./flow-time";
import { PlayButton, type Span, TimeHandle, usePlay } from "./time-handle";

// Step 2.52, rows S20 and W2: any run can be taken back in time, from the events it has. It shows what they say and no more, and nothing
// can be done to a moment that is over.

const clock = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });
const HOUR = 3_600_000;

/** A run as it stood: how many of its events there were, and the last one of those. */
export type RunPast = { span: Span; shown: Shown; count: number; last: ProgressEvent | undefined; go: (t: Shown) => void; playing: boolean; play: () => void; stop: () => void };

/** `run` names what the pane follows, so another run starts at now. */
export function useRunPast(run: Run | null, events: readonly ProgressEvent[]): RunPast {
  const [at, setAt] = useState<{ run: string; t: number } | null>(null);
  const id = run?.id ?? "";
  const times = events.map((e) => Date.parse(e.at));
  const from = times[0] ?? 0;
  const span: Span = { from, now: Math.max(from, times.at(-1) ?? 0), changes: [...new Set(times.filter((t) => t > from))].sort((a, b) => a - b) };
  const show = (t: Shown) => setAt(t === null || t >= span.now ? null : { run: id, t });
  const { playing, start, stop } = usePlay(show);
  const shown = at && at.run === id && at.t < span.now ? Math.max(at.t, from) : null;
  // They are in the order they came, and each at its own time or the same one.
  const count = shown === null ? events.length : upTo(times, shown);
  return {
    span,
    shown,
    count,
    last: events[count - 1],
    go(t) {
      stop();
      show(t);
    },
    playing,
    play() {
      show(from);
      start(moments(span.changes, from));
    },
    stop,
  };
}

/** The handle under a run's events, a play, and what stands there while it is back in time. A run with one moment has none to go to. */
export function RunTime({ past }: { past: RunPast }) {
  const { span, shown, playing } = past;
  if (!span.changes.length) return null;
  const says = (t: number) => (span.now - span.from < HOUR ? clock.format(t) : saidAt(t, span.now));
  return (
    <div data-run-time={shown === null ? "now" : "past"} className="grid gap-2">
      <TimeHandle at={span} shown={shown} go={past.go} marks={false} wide={false} says={says} end={<PlayButton data-run-play="" says="Play it" playing={playing} onPlay={past.play} onStop={past.stop} />} />
      {shown === null ? null : (
        <p className="m-0 flex items-center gap-3 rounded-sm border border-border-2 bg-bg-2 px-3 py-1 text-sm">
          <span role="status" aria-live={playing ? "off" : "polite"} className="min-w-0 wrap-anywhere">
            {/* The handle says the time beside it. A screen reader is told it here. */}
            This is how it stood <span aria-hidden="true">then.</span>
            <span className="sr-only">on {says(shown)}.</span>
          </span>
          <Button className="ml-auto shrink-0" onClick={() => past.go(null)}>
            Back to now
          </Button>
        </p>
      )}
    </div>
  );
}
