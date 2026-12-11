// Step 1.49, Lines' door 8: whether the device is in dark, as it changes, for a person who follows the system.
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-color-scheme: dark)";
const listen = (heard: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", heard);
  return () => m.removeEventListener("change", heard);
};
const isDark = () => window.matchMedia(QUERY).matches;

/** True while the device is in dark. It changes when the device does, with nothing reloaded. */
export const useSystemDark = (): boolean => useSyncExternalStore(listen, isDark, () => false);
