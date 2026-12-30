import { isPictureSource, type Picture, type Section } from "@wxbase/contracts";
import { Button, cx } from "@wxbase/ui";
import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
import { blocksOf, captionOf, type Cell, cellsOf, FIRST_PART, firstPart, isDrawing, type LongBlock, type LongItem, type Run, sentencesInRuns } from "./long-words";
import { moreRef } from "./more-right";
import { readAs, useReads } from "./reads";
import { Sentences, Whole } from "./sentences";

// Step 2.21, release 0.10.0: a section's long words and its pictures, on a record's page, in its float and in a preview. The
// words are text from start to end: React writes them, so nothing in them runs. long-words.ts reads where each part begins.

function OneRun({ run }: { run: Run }) {
  // In a sentence, code goes to the next line whole. It broke at its own dashes, as "--" and then "again".
  if (run.as === "code") return <code className="inline-block max-w-full rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-1 font-num">{run.words}</code>;
  if (run.as === "strong") return <strong className="font-label">{run.words}</strong>;
  return <>{run.words}</>;
}

/** Row S17: each sentence whole where it fits, as everywhere. */
function Line({ words }: { words: string }) {
  return sentencesInRuns(words).map((runs, i) => (
    <Fragment key={i}>
      {i ? " " : null}
      <Whole>
        {runs.map((r, j) => (
          <OneRun key={j} run={r} />
        ))}
      </Whole>
    </Fragment>
  ));
}

/** room: the longest number of its list, so 1. and 10. end in one line, and so do the words after them. */
function Item({ item, room }: { item: LongItem; room: number }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-2" style={{ marginLeft: `calc(var(--wx-space-4) * ${item.deep})` }}>
      <span aria-hidden={item.mark === "•"} className="text-right text-text-2 tabular-nums" style={{ minWidth: `${room}ch` }}>
        {item.mark}
      </span>
      <span>
        <Line words={item.words} />
      </span>
    </li>
  );
}

const roomOf = (items: readonly LongItem[]): number => Math.max(...items.map((i) => i.mark.length));

/**
 * A table stands in a box that scrolls sideways when it must. Its words wrap first, each one whole. Step 2.23: in the chat it took
 * the chat's own rule, which may break a word anywhere, and a narrow pane showed "Stat us".
 */
function Table({ head, rows, right }: { head: readonly string[]; rows: readonly (readonly string[])[]; right: readonly boolean[] }) {
  return (
    <div data-long-table="" className="grid min-w-0 grid-cols-[minmax(0,1fr)] rounded-sm border border-border">
      <div ref={moreRef} tabIndex={0} role="group" aria-label="A table" className="wx-ring-in overflow-x-auto">
        <table className="min-w-full border-collapse text-left wrap-break-word">
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} scope="col" className={cx("border-b border-border px-3 py-1 text-xs font-label text-text-2", right[i] && "text-right")}>
                  <Line words={h} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-border last:border-b-0">
                {head.map((_, j) => (
                  <td key={j} className={cx("max-w-[calc(var(--wx-text-sm)*24)] min-w-[calc(var(--wx-text-sm)*4)] px-3 py-1 align-top", right[j] && "text-right tabular-nums")}>
                    <Line words={r[j] ?? ""} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OneCell({ cell }: { cell: Cell }) {
  if (!cell.wide) return <>{cell.text}</>;
  return (
    <span data-cell={cell.wide} className={cx("inline-flex justify-center", cell.wide === 2 ? "w-[calc(var(--wx-one-letter)*2)]" : "w-[var(--wx-one-letter)]")}>
      {cell.text}
    </span>
  );
}

/** Code and text drawings keep their own lines. One wider than its room scrolls sideways, and its edge fades while more follows. */
function Kept({ text, named }: { text: string; named?: string | undefined }) {
  return (
    <figure data-kept-lines="" className="m-0 grid min-w-0 grid-cols-[minmax(0,1fr)] rounded-sm border border-border bg-bg">
      {captionOf(named) ? <figcaption className="border-b border-border px-3 py-1 font-num text-xs text-text-2 wrap-anywhere">{captionOf(named)}</figcaption> : null}
      <pre ref={moreRef} tabIndex={0} aria-label={named ? `As it was written: ${named}` : "As it was written"} role="group" className={cx("wx-ring-in m-0 overflow-x-auto px-3 py-2 font-num text-xs whitespace-pre [tab-size:4]", isDrawing(text) ? "wx-drawing leading-[1.25]" : "leading-[1.5]")}>
        {text.split("\n").map((line, i) => (
          <Fragment key={i}>
            {i ? "\n" : null}
            {cellsOf(line).map((c, j) => (
              <OneCell key={j} cell={c} />
            ))}
          </Fragment>
        ))}
      </pre>
    </figure>
  );
}

function Lines({ lines }: { lines: readonly string[] }) {
  return (
    <p className="m-0 max-w-[var(--wx-reading)] wrap-anywhere">
      {lines.map((l, i) => (
        <span key={i} className="block">
          <Line words={l} />
        </span>
      ))}
    </p>
  );
}

function Block({ block }: { block: LongBlock }) {
  if (block.kind === "kept") return <Kept text={block.text} named={block.named} />;
  if (block.kind === "table") return <Table head={block.head} rows={block.rows} right={block.right} />;
  if (block.kind === "rule") return <hr className="m-0 w-full border-0 border-t border-border" />;
  if (block.kind === "heading")
    return (
      <p role="heading" aria-level={Math.min(6, block.level + 3)} className={cx("m-0 -mb-2 max-w-[var(--wx-reading)] pt-3 font-label wrap-anywhere first:pt-0", block.level < 3 ? "font-display text-md" : "text-sm")}>
        <Line words={block.words} />
      </p>
    );
  if (block.kind === "list")
    return (
      <ul className="m-0 grid max-w-[var(--wx-reading)] list-none gap-1 p-0 wrap-anywhere">
        {block.items.map((it, i) => (
          <Item key={i} item={it} room={roomOf(block.items)} />
        ))}
      </ul>
    );
  if (block.quoted)
    return (
      <blockquote className="m-0 grid max-w-[var(--wx-reading)] grid-cols-[auto_minmax(0,1fr)] gap-2 text-text-2">
        {/* Row L5: no stripe down the left. An opening mark says that these are someone's words. */}
        <span aria-hidden="true" className="font-display text-xl leading-none">
          {"\u201c"}
        </span>
        <Lines lines={block.lines} />
      </blockquote>
    );
  return <Lines lines={block.lines} />;
}

const thousands = (n: number) => (Math.round(n / 1000) * 1000).toLocaleString("en");

/**
 * Step 2.29: drawn again only when its text is another one. The page around it draws again whenever something on it changes, and
 * several times a second while an agent's words arrive. The React Compiler kept this, and an app may build without it.
 */
export const LongWords = memo(function LongWords({ text }: { text: string }) {
  const [room, setRoom] = useState(FIRST_PART);
  const blocks = useMemo(() => blocksOf(text), [text]);
  const part = useMemo(() => firstPart(blocks, room), [blocks, room]);
  return (
    <div data-long-words="" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 text-sm">
      {part.blocks.map((b, i) => (
        <Block key={i} block={b} />
      ))}
      {part.shown < part.all ? (
        <div data-long-more="" className="grid justify-items-start gap-1 border-t border-border pt-3">
          <p className="m-0 text-text-2">
            <Sentences words={`This is the first part, about ${thousands(part.shown)} of its ${thousands(part.all)} letters.`} />
          </p>
          <Button onClick={() => setRoom(room * 2)}>Show more of it</Button>
        </div>
      ) : null}
    </div>
  );
});

type Seen = Extract<Picture, { src: string }>;

/** One picture. As wide as its room, and at its own size when a person asks, in a box of its own that scrolls. */
function Shown({ picture }: { picture: Seen }) {
  const [tries, setTries] = useState(0);
  const [lost, setLost] = useState(false);
  const [own, setOwn] = useState(false);
  const [cut, setCut] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // Whether it is drawn smaller than it is. Only then is there a larger one to ask for.
  const measure = () => {
    const el = img.current;
    if (el && !own) setCut(el.naturalWidth > el.clientWidth + 1);
  };
  useEffect(() => {
    const el = img.current;
    if (!el || own) return;
    const size = new ResizeObserver(() => setCut(el.naturalWidth > el.clientWidth + 1));
    size.observe(el);
    return () => size.disconnect();
  }, [own, tries, lost]);
  // The picture above it grew or shrank, so the button that did it may have left the screen.
  const swap = (button: HTMLElement) => {
    setOwn(!own);
    requestAnimationFrame(() => button.scrollIntoView({ block: "nearest" }));
  };
  if (lost || !isPictureSource(picture.src))
    return (
      <div data-picture="lost" className="grid basis-full justify-items-start gap-1 rounded-sm border border-dashed border-border-2 px-3 py-2 text-text-2">
        <p className="m-0">
          <Sentences words="The picture did not load. This is what it shows." />
        </p>
        <p className="m-0 text-text wrap-anywhere">
          <Sentences words={[picture.alt.replace(/([^.!?])$/, "$1."), picture.says].filter(Boolean).join(" ")} />
        </p>
        <Button
          onClick={() => {
            setLost(false);
            setTries(tries + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  return (
    <figure data-picture={own ? "own" : "fits"} className={cx("m-0 grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)] content-start justify-items-start gap-1", own && "basis-full")}>
      {/* At its own size it scrolls sideways in its box, and down with the page. Two ways down would hold a person in it. */}
      <div ref={moreRef} className={cx("max-w-full rounded-sm border border-border", own && "wx-ring-in w-full overflow-x-auto")} {...(own ? { tabIndex: 0, role: "group", "aria-label": "The picture, at its own size" } : {})}>
        <img
          key={tries}
          ref={img}
          src={picture.src}
          alt={picture.alt}
          width={picture.wide}
          height={picture.tall}
          decoding="async"
          // Step 2.29: a picture on another host never tells that host which record is being read, and one far down waits.
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={measure}
          onError={() => setLost(true)}
          className={cx("wx-picture block h-auto rounded-sm", own ? "max-w-none" : "max-w-full")}
        />
      </div>
      {picture.says ? (
        <figcaption className="text-xs text-text-2 wrap-anywhere">
          <Sentences words={picture.says} />
        </figcaption>
      ) : null}
      {cut || own ? (
        <Button onClick={(e) => swap(e.currentTarget)}>
          {own ? "Fit it to the page" : "Show it at its own size"}
        </Button>
      ) : null}
    </figure>
  );
}

/** Two pictures of one section may have the same address. */
const keyOf = (p: Picture, i: number) => ("src" in p ? `${i}-${p.src}` : `held-${i}`);

/** What a section holds before its rows: its long words, then its pictures. Null when it holds neither. */
export function SectionWords({ of, className }: { of: Section; className?: string }) {
  const text = readAs(useReads(), of.text, of.detail);
  if (!text && !of.pictures?.length) return null;
  return (
    <div data-section-words="" className={cx("col-span-full grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 text-sm", className)}>
      {text ? <LongWords text={text} /> : null}
      {/* Step 2.49: two that fit beside each other stand so, like a before and an after. A wide one has the room to itself, as before. */}
      {of.pictures?.length ? (
        <div className="flex min-w-0 flex-wrap gap-3">
          {of.pictures.map((p, i) =>
            "src" in p ? (
              <Shown key={keyOf(p, i)} picture={p} />
            ) : (
              <p key={keyOf(p, i)} data-picture="held" className="m-0 basis-full rounded-sm border border-dashed border-border-2 px-3 py-2 text-text-2 wrap-anywhere">
                <Sentences words={p.heldBack} />
              </p>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
