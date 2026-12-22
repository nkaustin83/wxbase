import { useEffect, useLayoutEffect, useRef } from "react";
import { isMicKey, letsGo, MIC_KEYS } from "./mic-keys";
import type { MicKeyId } from "./settings";
import { useSpeech } from "./speech";

// Step 1.72, row A8: a key that holds the mic, from anywhere in the page. Nate's ruling, Dec 20: "A key in the page now,
// then the host's key at step 2.8. Holding it talks into the field I am in. Each person can change it in the settings."
// The words land where the mic button's do: the field the person was in, or the ask box. Letting go stops it.

/** Listens for the key while it is drawn. A phone has no such key: its mic is the bottom row's. */
export function MicKeyListener({ id }: { id: MicKeyId }) {
  const speech = useSpeech();
  // The newest speech, set before the next key can come, so a quick tap is heard to stop.
  const latest = useRef(speech);
  useLayoutEffect(() => {
    latest.current = speech;
  });
  useEffect(() => {
    const k = MIC_KEYS[id];
    if (!k) return;
    let held = false;
    const stop = () => {
      if (!held) return;
      held = false;
      latest.current.stop();
    };
    const down = (e: globalThis.KeyboardEvent) => {
      if (!isMicKey(k, e) || !latest.current.supported) return;
      // It types nothing, in a field or out of one, however long it repeats.
      e.preventDefault();
      e.stopPropagation();
      if (held || e.repeat) return;
      held = true;
      latest.current.start();
    };
    const up = (e: globalThis.KeyboardEvent) => {
      if (!held || !letsGo(k, e)) return;
      e.preventDefault();
      stop();
    };
    // The page hears no key let go in another window, so leaving the page lets go.
    document.addEventListener("keydown", down, true);
    document.addEventListener("keyup", up, true);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      stop();
      document.removeEventListener("keydown", down, true);
      document.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [id]);
  return null;
}
