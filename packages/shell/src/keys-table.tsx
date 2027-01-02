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
/** `flow`, step 2.51: the keys of a Flow. `one`, step 2.65: of one thing at a time. An app that has none does not list them. */
export type KeyGroup = { where: string; rows: readonly KeyRow[]; flow?: true; one?: true };

export const KEYS: readonly KeyGroup[] = [
  {
    where: "Anywhere",
    rows: [
      { press: [["Ctrl", "/"]], does: "Go to the ask box.", codes: ["/"], in: ["dock.tsx"] },
      // Row S27, Nate's pick on Dec 5: "Planning's three, plus Alt Enter to add to the tray"
      { press: [["Ctrl", "K"]], does: "Find anything: a record, something said, something you kept, or a place.", codes: ["k", "K"], in: ["find-door.tsx"] },
      { press: [["?"]], does: "Show these keys. Not while you type in a box.", codes: ["?"], in: ["keys.tsx"] },
      { press: [["Esc"]], does: "Close what is on top: the menu, the list of projects, a preview, Find anything, this page, a phone's rail, the filter icon's menu, a phone's ask sheet, or the top float.", codes: ["Escape"], in: ["pick-menu.tsx", "dock.tsx", "find.tsx", "find-door.tsx", "floats.tsx", "in-window.ts", "keys.tsx", "menu.tsx", "preview.tsx", "shell.tsx"] },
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
      { press: [["Enter"]], does: "Open it as a float, and close the box. On a place, go there. On a line someone said, open its channel at that line.", codes: ["Enter"], in: ["find.tsx", "find-door.tsx"] },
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
    // Step 2.65. Nate's pick on one-keys, Dec 31: "Numbers: 1, 2, 3, in the order of the buttons". A number is read as a number in
    // one-by-one.tsx, so no code is named here for it.
    where: "In Needs you, one at a time",
    one: true,
    rows: [
      { press: [["1"], ["2"], ["3"]], does: "Press the first button of the card, the second, the third, and so on.", codes: [], in: [] },
      { press: [["→"]], does: "Skip it, and go to the next card.", codes: ["ArrowRight"], in: ["one-by-one.tsx"] },
      { press: [["←"]], does: "Go back to the card before.", codes: ["ArrowLeft"], in: ["one-by-one.tsx"] },
      { press: [["U"]], does: "Take back the last thing done here, where it can be.", codes: ["u", "U"], in: ["one-by-one.tsx"] },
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

export type KeysListed = { noChat: boolean; mic: MicKeyId; flow: boolean; one: boolean };
export function KeysTable({ noChat, mic, flow, one }: KeysListed) {
  const noOne = useNoOne();
  const does = (r: KeyRow) => (noOne && r.alone) || r.does;
  const micPress = MIC_KEYS[mic]?.press ?? null;
  const micTaken = takenWords(mic, "keys");
  return KEYS.filter((g) => (flow || !g.flow) && (one || !g.one)).map((g) => (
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
  ));
}
