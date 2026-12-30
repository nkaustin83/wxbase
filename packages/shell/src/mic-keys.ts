import type { MicKeyId } from "./settings";

// Step 1.72, row A8: the keys that can hold the mic, and what the keys page and Settings say of them. No import here runs, so
// the keys page reads this file with no loop through the speech code, and a check can read it in plain Node.
// Ctrl Space was planning's first candidate. Windows takes it to switch a Chinese input method on and off, and a Mac lists
// it too, so the first key is Ctrl Shift Space, which Chrome, Edge, Windows, and the Mac name nowhere. Checked Dec 20.
//
// Step 1.78, Nate's order of Dec 21, item 6: which apps take a key for the whole machine. A page never hears a key another
// app took first, so each key says who takes it. Read Dec 21:
// - 1Password lists Ctrl Shift Space on Windows under "Global keyboard shortcuts", as Show Quick Access. Its Settings can
//   change it. On a Mac its key is another one. https://support.1password.com/keyboard-shortcuts/
// - Slack mutes a huddle with Ctrl Shift Space on Windows, and says nowhere that it works outside Slack, so it is not named
//   here. https://slack.com/help/articles/201374536-Slack-keyboard-shortcuts
// - Apple lists Control Space, "Select the previous or next input source", and no Control Shift Space.
//   https://support.apple.com/en-us/102650
// - PowerToys, ChatGPT, Claude, and Alfred list other keys. Wispr Flow and Raycast name no first key on the pages read.

/** Where the words about a key are read. A person in Settings is told to pick another key here, not in Settings. */
type ReadAt = "settings" | "keys";
type MicKey = {
  press: readonly string[];
  code: string;
  ctrl: boolean;
  shift: boolean;
  /** Who takes the key before the page can hear it. */
  taken?: string;
  /** What to do about it, in the words of the place that says it. Step 1.79. */
  instead?: Readonly<Record<ReadAt, string>>;
};
export const MIC_KEYS: Readonly<Record<MicKeyId, MicKey | null>> = {
  "ctrl-shift-space": {
    press: ["Ctrl", "Shift", "Space"],
    code: "Space",
    ctrl: true,
    shift: true,
    taken: "1Password on Windows takes this key first, in every window.",
    instead: { settings: "If you use it, change the key in 1Password, or pick another one here.", keys: "If you use it, change the key in 1Password, or pick another one in Settings." },
  },
  "ctrl-space": { press: ["Ctrl", "Space"], code: "Space", ctrl: true, shift: false, taken: "Windows takes this key first where a Chinese keyboard is set up, and so does a Mac with more than one keyboard language." },
  f8: { press: ["F8"], code: "F8", ctrl: false, shift: false },
  none: null,
};
/** Who takes this key first and what to do about it, as Settings or the keys page says it. Nothing, for a key no one takes. */
export const takenWords = (mic: MicKeyId, at: ReadAt): string => [MIC_KEYS[mic]?.taken, MIC_KEYS[mic]?.instead?.[at]].filter(Boolean).join(" ");
/** What the keys page and Settings say of it. The page's key hears a person only while the page has focus. */
const micDoes = (orElse: string) => `Hold to talk, from anywhere on this page, also while you type in a box. Let go to stop. The words land in the box you were in${orElse}. It works while this page has focus. The desktop app's key, when there is one, will work from any window.`;
export const MIC_KEY_DOES = micDoes(", or the ask box");
/** Where nothing can answer an ask, no words land in the ask box. */
export const MIC_KEY_ALONE = micDoes("");

type Pressed = Pick<globalThis.KeyboardEvent, "code" | "ctrlKey" | "shiftKey" | "altKey" | "metaKey">;
/** Whether this press is the key, with its Ctrl and Shift as the key has them, and no Alt or Windows key. */
export const isMicKey = (k: MicKey, e: Pressed): boolean => e.code === k.code && e.ctrlKey === k.ctrl && e.shiftKey === k.shift && !e.altKey && !e.metaKey;
/** Whether letting this go lets go of the key: the key itself, or a Ctrl or Shift it holds with it. */
export const letsGo = (k: MicKey, e: { code: string }): boolean => e.code === k.code || (k.ctrl && e.code.startsWith("Control")) || (k.shift && e.code.startsWith("Shift"));
