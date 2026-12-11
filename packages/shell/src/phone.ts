import { breakpoints } from "@wxbase/tokens";
import { useSyncExternalStore } from "react";

// A phone's width, as the shell's frame reflows at it. Row S14. One place, so the floats, the menu, the notes, and the
// Brief all mean the same thing by a phone.

const PHONE = `(width < ${breakpoints.desk})`;
const watchPhone = (change: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", change);
  return () => m.removeEventListener("change", change);
};
/** True on a phone's width, now. For code that runs on a press, not while drawing. */
export const phoneNow = (): boolean => window.matchMedia(PHONE).matches;
/** True on a phone's width, and drawn again when that changes. */
export const usePhone = () => useSyncExternalStore(watchPhone, phoneNow, () => false);
