import { Button } from "@wxbase/ui";
import type { ReactNode } from "react";
import { article, bare, type DraftSurface, draftWords, type OpenDraft } from "./draft-fit";
import { CanvasSurface } from "./layouts";
import { Sentences } from "./sentences";
import { Stopped, type WayBack } from "./stopped";

export * from "./draft-fit";

/**
 * A draft on the stage, in the app's own surface. The frame is the mount's: who drafted it, Accept, and Clear, so every
 * app's drafts say the same thing. The surface inside is the app's, with its own boundary, row S14.
 */
export function DraftFrame(props: {
  draft: OpenDraft;
  surface: DraftSurface;
  problem: string | null;
  busy: boolean;
  onChange: (next: unknown) => void;
  onAccept: () => void;
  onClear: () => void;
  guard: { back: WayBack; plant?: ReactNode };
}) {
  const { draft, surface, problem, busy, guard } = props;
  return (
    <section data-draft={draft.shape} data-draft-by={draft.by ? (draft.model ? "model" : "agent") : "hand"} aria-label={`A draft of ${article(bare(surface.what))}`} className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-3 py-2">
        <p data-draft-says="" className="m-0 min-w-0 flex-1 text-sm text-text">
          {draftWords(draft, surface.what)}
        </p>
        <div className="flex shrink-0 gap-2">
          <Button data-draft-clear="" disabled={busy} onClick={props.onClear}>
            Clear
          </Button>
          <Button data-draft-accept="" tone="primary" disabled={busy} onClick={props.onAccept}>
            Accept
          </Button>
        </div>
        {problem ? (
          <p data-draft-problem="" role="alert" className="m-0 basis-full text-sm text-text-2">
            <Sentences words={problem} />
          </p>
        ) : null}
      </div>
      <Stopped region="surface" back={guard.back} plant={guard.plant}>
        <CanvasSurface label={`${bare(surface.what)}, owned by ${surface.owner}`} css={surface.css ?? ""} parts={surface.parts}>
          {surface.body({ value: draft.value, change: props.onChange })}
        </CanvasSurface>
      </Stopped>
    </section>
  );
}
