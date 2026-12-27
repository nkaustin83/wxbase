import { type EntityView, goneSays, isGone, type Pointer, type Ref } from "@wxbase/contracts";
import { FloatFrame } from "@wxbase/ui";
import { type RefObject, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useFitWidth } from "./fit-width";
import { EntityBody, goneLine } from "./floats";
import { FLOAT_MIN, FLOAT_NARROW } from "./geometry";
import { Sentences } from "./sentences";

// Preview, in the right click menu. Step 1.69, rows S21 and S23. Nate's pick of Dec 19: "On a desktop, a small look that
// isn't kept". It shows the record beside what was clicked, and it is no float: it joins no list, and nothing brings it
// back. Esc, its ×, a click elsewhere, or focus going elsewhere closes it. A phone has none, since Open is its sheet.

/** A record to look at, the box of what was clicked, and where focus goes back to. */
export type Look = { ref: Ref; at: DOMRect; from: HTMLElement | null };

const GAP = 6;

/** Below what was clicked, or above it when there is more room there. It is never taller than the room it has. */
export function besideOf(at: { top: number; bottom: number }, windowHeight: number): { top: number; maxHeight: number } | { bottom: number; maxHeight: number } {
  const below = windowHeight - at.bottom - GAP * 2;
  const above = at.top - GAP * 2;
  return below >= windowHeight * 0.4 || below >= above ? { top: at.bottom + GAP, maxHeight: below } : { bottom: windowHeight - at.top + GAP, maxHeight: above };
}

/** The preview itself and the menu over it. A press or focus in either leaves it open. */
const HERE = "[data-wx-preview], [data-wx-menu]";
const here = (e: Event) => e.composedPath().some((n) => n instanceof Element && n.matches(HERE));

export function Preview({ look, read, onOpen, onClose, box }: { look: Look; read: (p: Pointer) => Promise<EntityView>; onOpen: (r: Ref, from?: DOMRect) => void; onClose: () => void; box: RefObject<HTMLDivElement | null> }) {
  const [view, setView] = useState<EntityView | "missing" | "unread" | null>(null);
  const [why, setWhy] = useState<string | undefined>(undefined);
  useEffect(() => {
    let on = true;
    read(look.ref).then(
      (v) => on && setView(v),
      (e: unknown) => {
        if (!on) return;
        setWhy(goneSays(e));
        setView(isGone(e) ? "missing" : "unread");
      },
    );
    return () => {
      on = false;
    };
  }, [look, read]);

  /** Closed by the keyboard or its ×, focus goes back to what was clicked. A press elsewhere keeps its own. */
  const shut = () => {
    onClose();
    if (look.from?.isConnected) look.from.focus();
  };

  useEffect(() => {
    const away = (e: Event) => {
      if (!here(e)) onClose();
    };
    // Esc is the preview's, so the float under it stays. With the menu open over it, Esc is the menu's.
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("[data-wx-menu]")) return;
      e.preventDefault();
      onClose();
      if (look.from?.isConnected) look.from.focus();
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("focusin", away, true);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("popstate", onClose);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("focusin", away, true);
      document.removeEventListener("keydown", esc, true);
      window.removeEventListener("popstate", onClose);
    };
  }, [look, onClose]);

  const known = view && typeof view !== "string" ? view : null;
  // Step 1.103, row S17: as wide as its words need, as a float is.
  const wide = useFitWidth(box, known ? "record" : typeof view === "string" ? view : "opening", "words") ?? FLOAT_MIN.w;
  return createPortal(
    <div
      ref={box}
      data-wx-preview=""
      tabIndex={-1}
      style={{ width: wide, left: `max(${GAP}px, min(${look.at.left}px, calc(100% - ${wide + GAP}px)))`, ...besideOf(look.at, window.innerHeight) }}
      className="wx-fits fixed z-50 flex outline-none"
    >
      <FloatFrame narrow={wide < FLOAT_NARROW} crumb="A preview" title={known ? known.title : look.ref.label} onClose={shut} className="w-full">
        {view === "missing" ? (
          <p className="m-0 text-text-2"><Sentences words={goneLine(why)} /></p>
        ) : view === "unread" ? (
          <p className="m-0 text-text-2">It could not be read.</p>
        ) : known ? (
          <EntityBody
            view={known}
            onOpen={(r, from) => {
              onClose();
              onOpen(r, from);
            }}
          />
        ) : (
          <p className="m-0 text-text-2">Opening.</p>
        )}
      </FloatFrame>
    </div>,
    document.body,
  );
}
