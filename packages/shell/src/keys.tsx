import { type KeyboardEvent, useEffect, useId, useRef, useSyncExternalStore } from "react";
import type { KeysListed } from "./keys-table";
import { LateWords, useLate } from "./late-part";
import { laterPart, useLaterSoon } from "./later-part";
import type { MicKeyId } from "./settings";

// The page that lists the keys, row S24: its frame, and the ? that opens it. What it lists is keys-table.tsx, which comes after the page's
// start, step 2.65: few people open it, and every page of every app loaded it first.

function KeysHere(p: KeysListed) {
  const late = useLate(laterPart);
  if (late.part) return <late.part.KeysTable {...p} />;
  return (
    <div className="col-span-full">
      <LateWords late={late} coming="Reading the keys." failed="The keys could not be shown. A piece of the page did not load." still="The keys still could not be shown. A reload gets a fresh page." />
    </div>
  );
}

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

/**
 * The page that lists the keys, over the stage. It opens from the ask box's line or with ?, and Esc or Close shuts it,
 * leaving every float under it as it was. It is the browser's own dialog, so it holds focus while open and gives it
 * back to where it was when it shuts.
 */
export function KeysPage({ noChat = false, mic = "none", flow = false, one = false }: { noChat?: boolean | undefined; mic?: MicKeyId | undefined; flow?: boolean | undefined; one?: boolean | undefined }) {
  const open = useSyncExternalStore(watch, () => page.open, () => false);
  useLaterSoon();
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
        {open ? <KeysHere noChat={noChat} mic={mic} flow={flow} one={one} /> : null}
      </div>
    </dialog>
  );
}
