import { type KeyboardEvent, useEffect, useId, useRef, useSyncExternalStore } from "react";
import { CHAT_WORDS } from "./chat";
import { MIC_KEY_ALONE, MIC_KEY_DOES, MIC_KEYS, takenWords } from "./mic-keys";
import { useNoOne } from "./no-one";
import { Sentences } from "./sentences";
import type { MicKeyId } from "./settings";

// The page that lists the keys, row S24. Built at step 1.13 from Nate's base-love answer, Dec 4: "What I name, plus
// the two you found." And on Dec 5: "Make it a row: every key the shell handles is on the page." One table says
// every key the shell handles. The page is drawn from it. A check reads the shell's
// code and fails when a file handles a key its rows here do not list, or the table lists a key that file does not handle.

export type KeyRow = {
  /** What a person presses, as the page shows it. Each inner list is one way to do it, pressed together. */
  press: readonly (readonly string[])[];
  does: string;
  /** The key values the code compares, as a browser names them. */
  codes: readonly string[];
  /** The files in the shell that handle it. None when the browser does it, like Enter in a form. */
  in: readonly string[];
  /** Step 1.72: the key that holds the mic. Its press is the person's own pick in Settings, and a phone has none. */
  mic?: true;
  /** Step 2.55: what it does where nothing can answer an ask, when that is not the same. */
  alone?: string;
  /** Step 1.56, Lines' door 17: a key of the dock's chat alone. An app that leaves the chat out does not list it. */
  chat?: true;
};
/** `flow`, step 2.51: the keys of a Flow. An app that has none does not list them. */
export type KeyGroup = { where: string; rows: readonly KeyRow[]; flow?: true };

export const KEYS: readonly KeyGroup[] = [
  {
    where: "Anywhere",
    rows: [
      { press: [["Ctrl", "/"]], does: "Go to the ask box.", codes: ["/"], in: ["dock.tsx"] },
      // Row S27, Nate's pick on Dec 5: "Planning's three, plus Alt Enter to add to the tray"
      { press: [["Ctrl", "K"]], does: "Find anything: a record, something said, something you kept, or a place.", codes: ["k", "K"], in: ["find.tsx"] },
      { press: [["?"]], does: "Show these keys. Not while you type in a box.", codes: ["?"], in: ["keys.tsx"] },
      { press: [["Esc"]], does: "Close what is on top: the menu, the list of projects, a preview, Find anything, this page, a phone's rail, the filter icon's menu, a phone's ask sheet, or the top float.", codes: ["Escape"], in: ["pick-menu.tsx", "dock.tsx", "find.tsx", "floats.tsx", "in-window.ts", "keys.tsx", "menu.tsx", "preview.tsx", "shell.tsx"] },
      // Step 1.35, row A1: "Esc steps down." Its words live with the dock's chat parts, row S7e.
      // oxlint-disable-next-line wx/no-chat -- a file's name, which the keys check reads, and the page never shows.
      { press: [["Esc"]], does: CHAT_WORDS.esc, codes: ["Escape"], in: ["chat.tsx"], chat: true },
      // Step 1.72, row A8. Handled by its place on the keyboard, not by a key's name, in mic-key.tsx.
      { press: [], does: MIC_KEY_DOES, alone: MIC_KEY_ALONE, codes: [], in: [], mic: true },
      { press: [["Esc"]], does: "In the form of an action, put it away. Its words are kept.", codes: ["Escape"], in: ["form.tsx"] },
      { press: [["Ctrl", "Enter"]], does: "In the form of an action, send it.", codes: ["Enter"], in: ["form.tsx"] },
      { press: [["Menu"], ["Shift", "F10"]], does: "Open the menu right click opens, for what has focus. The browser sends these keys as a right click. In a box you type in, its own menu.", codes: [], in: [] },
    ],
  },
  {
    where: "In Find anything",
    rows: [
      { press: [["↑"], ["↓"]], does: "Move between what it found.", codes: ["ArrowUp", "ArrowDown"], in: ["find.tsx"] },
      { press: [["Enter"]], does: "Open it as a float, and close the box. On a place, go there. On a line someone said, open its channel at that line.", codes: ["Enter"], in: ["find.tsx"] },
      { press: [["Ctrl", "Enter"]], does: "Open it, and keep the box up, so one search builds a set. On a place, the same as Enter.", codes: [], in: [] },
      { press: [["Alt", "Enter"]], does: "Add it to the tray, and keep the box up. A place or a line is not added.", codes: [], in: [] },
      { press: [["Shift", "Enter"]], does: "Open its channel, and close the box. A thing with no channel opens as Enter opens it.", codes: [], in: [] },
    ],
  },
  {
    where: "In a note",
    rows: [{ press: [["Enter"]], does: "In the comment box, add the comment.", codes: ["Enter"], in: ["notes.tsx"] }],
  },
  {
    // Row S7e, step 1.18: a channel's box takes talk only.
    where: "In a channel's box",
    rows: [
      { press: [["Enter"]], does: "Send the line. While names show after @, name the one picked.", codes: ["Enter"], in: ["talk.tsx"] },
      { press: [["Shift", "Enter"]], does: "Start a new line in the box.", codes: [], in: [] },
      { press: [["@"]], does: "Name someone. A short list of people shows.", codes: [], in: [] },
      { press: [["↑"], ["↓"]], does: "Move between the names.", codes: ["ArrowUp", "ArrowDown"], in: ["talk.tsx"] },
      { press: [["Tab"]], does: "Name the one picked.", codes: ["Tab"], in: ["talk.tsx"] },
      { press: [["Esc"]], does: "Shut the names, or stop replying, or keep a line as it was. With none of those, close the float.", codes: ["Escape"], in: ["talk.tsx"] },
    ],
  },
  {
    where: "In the menu",
    rows: [
      { press: [["↑"], ["↓"]], does: "Move between its items.", codes: [], in: [] },
      { press: [["Enter"]], does: "Do the item.", codes: [], in: [] },
      { press: [["A letter"]], does: "Go to the item that starts with it.", codes: [], in: [] },
    ],
  },
  {
    where: "Between places",
    rows: [
      { press: [["Alt", "←"]], does: "Back to the place before. The browser's Back is WX's Back.", codes: [], in: [] },
      { press: [["Alt", "→"]], does: "Forward again.", codes: [], in: [] },
    ],
  },
  {
    where: "In the ask box",
    rows: [{ press: [["Enter"]], does: "Send what you typed.", alone: "Says that there is no agent to ask yet. What you typed stays.", codes: ["Enter"], in: [] }],
  },
  {
    where: "On the mic",
    rows: [{ press: [["Space"], ["Enter"]], does: "Hold to talk. Let go to stop.", codes: [" ", "Enter"], in: ["dock.tsx"] }],
  },
  {
    where: "On the edge of the rail or the pane",
    rows: [
      { press: [["←"], ["→"]], does: "Move the edge one step.", codes: ["ArrowLeft", "ArrowRight"], in: ["edge.tsx"] },
      { press: [["Home"]], does: "Make the column as narrow as it goes.", codes: ["Home"], in: ["edge.tsx"] },
      { press: [["End"]], does: "Make the column as wide as it goes.", codes: ["End"], in: ["edge.tsx"] },
      { press: [["Enter"]], does: "Put both columns back to their first widths. A double click does the same.", codes: ["Enter"], in: ["edge.tsx"] },
    ],
  },
  {
    where: "On the edge of a float",
    rows: [
      { press: [["←"], ["→"]], does: "On a side, move it one step.", codes: ["ArrowLeft", "ArrowRight"], in: ["edge.tsx"] },
      { press: [["↑"], ["↓"]], does: "On its bottom, move it one step.", codes: ["ArrowUp", "ArrowDown"], in: ["edge.tsx"] },
    ],
  },
  {
    where: "In a Flow",
    flow: true,
    rows: [
      { press: [["↑"], ["↓"]], does: "Move between the items of a step.", codes: ["ArrowUp", "ArrowDown"], in: ["flow-hold.ts"] },
      { press: [["←"], ["→"]], does: "Go to the step before, or the next one.", codes: ["ArrowLeft", "ArrowRight"], in: ["flow-hold.ts", "flow-narrow.tsx"] },
      { press: [["Home"], ["End"]], does: "Go to the first item of a step, or the last.", codes: [], in: [] },
    ],
  },
  {
    where: "On the handle that goes back in time",
    rows: [
      { press: [["←"], ["↓"]], does: "Go one change earlier.", codes: ["ArrowLeft", "ArrowDown"], in: ["time-handle.tsx"] },
      { press: [["→"], ["↑"]], does: "Go one change later.", codes: ["ArrowRight", "ArrowUp"], in: ["time-handle.tsx"] },
      { press: [["Home"], ["End"]], does: "Go as far back as it goes, or to now.", codes: [], in: [] },
    ],
  },
  {
    where: "With the rail hidden",
    rows: [{ press: [["Tab"]], does: "Tab to the button that shows the rail. The rail shows while you are on it, and Enter keeps it open.", codes: ["Tab"], in: [] }],
  },
];

// Whether the page is open. One page for the shell, so the ask box's button and the ? key reach the same one.
const page = { open: false, watchers: new Set<() => void>() };
const tell = (open: boolean) => {
  if (page.open === open) return;
  page.open = open;
  for (const w of page.watchers) w();
};
const watch = (w: () => void) => {
  page.watchers.add(w);
  return () => {
    page.watchers.delete(w);
  };
};
/** Opens the page that lists the keys. */
export const showKeys = () => tell(true);
const hideKeys = () => tell(false);

/** Where a person types: there, ? is a question mark, and the menu key opens the browser's own menu. */
export const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");

/**
 * Step 1.55, Lines' door 13: what an event heard at the document was first aimed at. A Canvas is a shadow root, and at
 * the document its events are aimed at the Canvas's host, which is never a field. The first element of the event's path
 * is the field itself.
 */
export const aimedAt = (e: Event): EventTarget | null => e.composedPath()[0] ?? e.target;

/** One way to press it: its keys, side by side. */
function Press({ keys }: { keys: readonly string[] }) {
  return (
    <span className="inline-flex gap-1">
      {keys.map((k) => (
        <kbd key={k} className="rounded-sm border border-border-2 bg-bg-2 px-1 font-num text-xs text-text">
          {k}
        </kbd>
      ))}
    </span>
  );
}

/**
 * The page that lists the keys, over the stage. It opens from the ask box's line or with ?, and Esc or Close shuts it,
 * leaving every float under it as it was. It is the browser's own dialog, so it holds focus while open and gives it
 * back to where it was when it shuts.
 */
export function KeysPage({ noChat = false, mic = "none", flow = false }: { noChat?: boolean | undefined; mic?: MicKeyId | undefined; flow?: boolean | undefined }) {
  const noOne = useNoOne();
  const does = (r: KeyRow) => (noOne && r.alone) || r.does;
  const micPress = MIC_KEYS[mic]?.press ?? null;
  const micTaken = takenWords(mic, "keys");
  const open = useSyncExternalStore(watch, () => page.open, () => false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || typing(aimedAt(e))) return;
      e.preventDefault();
      showKeys();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // The browser says the dialog shut a moment after it shuts. When this page shut it, a ? may have opened the page again
  // in that moment, so the late word is not a person closing it. Only Esc's close, the browser's own, closes the page.
  const shutting = useRef(false);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) {
      shutting.current = true;
      d.close();
    }
  }, [open]);
  // Esc shuts the page at once, so ? in the moment after it opens the page again, and the late word is then ignored.
  const closed = () => {
    if (shutting.current) shutting.current = false;
    else if (!dialog.current?.open) hideKeys();
  };

  // Esc here closes this page only. The float under it stays open.
  const key = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === "Escape") e.stopPropagation();
  };

  // Its height is the browser's own cap for a dialog, which keeps it on the screen. Open, it is a grid: the list scrolls.
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-keys-page=""
      onClose={closed}
      onCancel={hideKeys}
      onKeyDown={key}
      className="m-auto w-[min(calc(100%-var(--wx-space-4)*2),var(--wx-reading))] grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-lg border border-border-2 bg-surface p-0 text-text shadow-lifted open:grid backdrop:bg-[color-mix(in_srgb,var(--wx-text)_24%,transparent)]"
    >
      <header className="flex items-start gap-2 border-b border-border px-3 py-2">
        <h2 id={titleId} className="m-0 min-w-0 flex-1 font-display text-md font-label">
          Keys
        </h2>
        <button type="button" onClick={hideKeys} aria-label="Close" className="wx-btn grid size-6 shrink-0 place-items-center rounded-sm text-text-2 hover:text-text">
          ×
        </button>
      </header>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-3 overflow-auto px-3 py-3 text-sm">
        {KEYS.filter((g) => flow || !g.flow).map((g) => (
          <section key={g.where} data-key-group={g.where} className="col-span-full grid grid-cols-subgrid gap-y-1">
            <h3 className="col-span-full m-0 text-xs font-label text-text-2">{g.where}</h3>
            <dl className="col-span-full m-0 grid grid-cols-subgrid items-baseline gap-y-1">
              {g.rows.filter((r) => !(noChat && r.chat) && !(r.mic && !micPress)).map((r) => (
                <div key={r.does} data-key-row="" className="contents">
                  <dt className="flex flex-wrap items-center gap-1">
                    {(r.mic && micPress ? [micPress] : r.press).map((p, i) => (
                      <span key={p.join("+")} className="inline-flex items-center gap-1">
                        {i > 0 ? <span className="text-xs text-text-2">or</span> : null}
                        <Press keys={p} />
                      </span>
                    ))}
                  </dt>
                  <dd className="m-0">
                    <Sentences words={r.mic && micTaken ? `${does(r)} ${micTaken}` : does(r)} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </dialog>
  );
}
