import type { MicKeyId } from "./settings";

// Step 1.72, row A8: the keys that can hold the mic, and what the keys page and Settings say of them. No import here runs, so
// the keys page reads this file with no loop through the speech code, and a check can read it in plain Node.
// Ctrl Space was planning's first candidate. Windows takes it to switch a Chinese input method on and off, and a Mac lists
// it too, so the first key is Ctrl Shift Space, which Chrome, Edge, Windows, and the Mac name nowhere. Checked Dec 20.

type MicKey = { press: readonly string[]; code: string; ctrl: boolean; shift: boolean };
export const MIC_KEYS: Readonly<Record<MicKeyId, MicKey | null>> = {
  "ctrl-shift-space": { press: ["Ctrl", "Shift", "Space"], code: "Space", ctrl: true, shift: true },
  "ctrl-space": { press: ["Ctrl", "Space"], code: "Space", ctrl: true, shift: false },
  f8: { press: ["F8"], code: "F8", ctrl: false, shift: false },
  none: null,
};
/** What the keys page and Settings say of it. The page's key hears a person only while the page has focus. */
export const MIC_KEY_DOES = "Hold to talk, from anywhere on this page, also while you type in a box. Let go to stop. The words land in the box you were in, or the ask box. It works while this page has focus. The desktop app's key, when there is one, will work from any window.";

type Pressed = Pick<globalThis.KeyboardEvent, "code" | "ctrlKey" | "shiftKey" | "altKey" | "metaKey">;
/** Whether this press is the key, with its Ctrl and Shift as the key has them, and no Alt or Windows key. */
export const isMicKey = (k: MicKey, e: Pressed): boolean => e.code === k.code && e.ctrlKey === k.ctrl && e.shiftKey === k.shift && !e.altKey && !e.metaKey;
/** Whether letting this go lets go of the key: the key itself, or a Ctrl or Shift it holds with it. */
export const letsGo = (k: MicKey, e: { code: string }): boolean => e.code === k.code || (k.ctrl && e.code.startsWith("Control")) || (k.shift && e.code.startsWith("Shift"));
