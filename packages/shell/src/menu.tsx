import { type MenuItem, PointMenu } from "@wxbase/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { type EntityView, isNote, isPage, isPlace, type Pointer, type Ref } from "@wxbase/contracts";
import { clearAllWords, type Floats } from "./floats";
import { aimedAt, typing } from "./keys";
import { phoneNow } from "./phone";
import { anchorAt } from "./notes";
import { recordOn } from "./opens";
import { type Look, Preview } from "./preview";
import { talkAt } from "./talk";

// Right click. Step 1.14, row S23. Nate's picks, Dec 4: "Menu of what exists." "Clear all floats." And on Dec 5:
// "WX's menu, except on text you selected and in fields." "The menu key and Shift F10 open the same menu from the
// keyboard." Nothing lives only in the menu, because a phone has no right click: each item is a button that already
// exists for what was clicked, or on the float it opens. Clear all floats, the one new action, is in the rail too.
// Preview is the one exception, step 1.69, Nate's pick of Dec 19: it is only in the menu, and only on a desktop.

type Shown = { at: { x: number; y: number }; label: string; items: MenuItem[] };

/** A card's or a chip's own buttons that the menu offers, in their order. Each one, picked, is that button pressed. */
function ownItems(target: HTMLElement): MenuItem[] {
  return [...target.querySelectorAll<HTMLButtonElement>("button[data-menu-item]")]
    .filter((b) => b.closest("[data-menu-target]") === target)
    .map((b) => ({ label: b.dataset["menuItem"] || (b.textContent ?? "").trim(), disabled: b.disabled, onSelect: () => b.click() }));
}

/** The elements an event passed through, from the one pressed outward. Inside a Canvas, through its shadow root to its host. */
const elementsOn = (path: readonly EventTarget[]) => path.filter((n): n is HTMLElement => n instanceof HTMLElement);

/** What opens a record by its own click: a button or a link. Anything else that names one is opened by the shell. */
const CLICKS = "button, a[href], [role='button'], [role='link']";

/**
 * What exists for what was clicked: a record's, a card's, or a chip's. Then Clear all floats, or Bring them back.
 * Step 1.59, Lines' door 21: what was clicked is read from the event's path, as `aimedAt` reads a field, so a row in a
 * Canvas is found inside its shadow root, not at its host. `open` is the shell's own, for a record named by no button.
 * `peek`, step 1.69, shows a record without keeping it. None on a phone.
 */
function menuFor(path: readonly EventTarget[], f: Floats, open: (r: Ref, from?: DOMRect) => void, peek: ((r: Ref, el: HTMLElement) => void) | null): Pick<Shown, "label" | "items"> {
  const items: MenuItem[] = [];
  let label = "The menu";
  const record = recordOn(path);
  const target = record ? null : (elementsOn(path).find((el) => el.matches("[data-menu-target]")) ?? null);
  if (record) {
    // What names a record opens it. Its float has Open the full record, the pin, and the tray: rows S22, S7a, and A15.
    label = `The menu for ${record.ref.label}`;
    // Open is the row's own click, as row S23 says: a row in a float opens inside that float, and one that names a place
    // goes there. Door 21: what names a record and has no click of its own, like a Canvas's host an app marked, is
    // opened by the shell, so Open always opens.
    const el = record.el;
    items.push({ label: "Open", onSelect: () => (el.isConnected && el.matches(CLICKS) ? el.click() : open(record.ref, el.isConnected ? el.getBoundingClientRect() : undefined)) });
    // A note is the shell's own, and a place is no record, so neither has anything to look at.
    const place = isPlace(record.ref) || isPage(record.ref);
    if (peek && !isNote(record.ref) && !place) items.push({ label: "Preview", onSelect: () => peek(record.ref, el) });
    const { full, rail, tray } = f;
    if (full && !place) items.push({ label: "Open the full record", onSelect: () => full(record.ref) });
    // Row R7, Nate's pick of Dec 7: pins on a phone, built now and kept on the device.
    if (rail) items.push({ label: rail.has(record.ref) ? "Unpin from the rail" : "Pin to the rail", onSelect: () => rail.toggle(record.ref) });
    if (tray) items.push({ label: tray.has(record.ref) ? "Take out of the tray" : "Add to the tray", onSelect: () => tray.toggle(record.ref) });
    // Row S28: the menu's second new action. Its other home is the float's foot.
    if (f.notes && !isNote(record.ref)) items.push({ label: "Add a note", onSelect: () => f.notes?.add(record.ref) });
    // Row S7e: its channel. Its other home is the float's foot.
    if (f.talk?.has(record.ref)) items.push({ label: "Open its channel", onSelect: () => f.openTalk(record.ref) });
  } else if (target) {
    label = `The menu for ${target.dataset["menuTarget"] ?? "this"}`;
    items.push(...ownItems(target));
    const about = anchorAt(target);
    if (f.notes && about) items.push({ label: "Add a note", onSelect: () => f.notes?.add(about) });
    // Row S7e: a card's, a chip's, or a rail pin's record, when it has a channel.
    const talkOn = about ?? talkAt(target);
    if (talkOn && f.talk?.has(talkOn)) items.push({ label: "Open its channel", onSelect: () => f.openTalk(talkOn) });
  }
  const apart = items.length > 0;
  items.push(f.cleared ? { label: "Bring them back", apart, onSelect: f.bringBack } : { label: clearAllWords(phoneNow()), apart, disabled: f.floats.length === 0, onSelect: f.clearAll });
  return { label, items };
}

/** Whether the pointer is on text a person selected. There, the browser's own menu shows, with Copy. */
function onSelected(x: number, y: number) {
  const s = window.getSelection();
  if (!s || s.isCollapsed) return false;
  for (let i = 0; i < s.rangeCount; i++) {
    for (const r of s.getRangeAt(i).getClientRects()) if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
  }
  return false;
}

/** The shell, and a preview, which sits over it. */
const IN_SHELL = ".wx-shell, [data-wx-preview]";

/**
 * Step 1.30, Nate's note on fixes-rows: "A phone's hold cannot lean on the browser's right-click signal. Safari on an
 * iPhone does not send it on a long press. Time the hold in WX, as hold to peek does". How long a finger holds still
 * before WX's menu opens, and how far it may wander and still be holding. Step 1.68, from his walk of Dec 19: "the hold
 * needs to shorten a little bit - the menu opens right when the iphone starts it's highlight on press feature". An iPhone's
 * own long press starts at about half a second, so the menu opens before it.
 */
export const HOLD_MENU_MS = 400;
const HOLD_MENU_SLOP = 10;
/** Where a hold is already something else, so it opens no menu: the mic, where a hold talks, and the corners, which peek. */
const HELD_ELSEWHERE = "[data-mic], [data-phone-rail], [data-phone-work]";

/**
 * WX's menu, on right click anywhere in the shell. The menu key and Shift F10 reach it too: the browser sends each one
 * as a right click on what has focus. Given the floats, for Clear all floats. Given how a record is read, for Preview:
 * with none, the menu offers no Preview.
 */
export function RightClick({ f, open, read }: { f: Floats; open?: ((r: Ref, from?: DOMRect) => void) | undefined; read?: ((p: Pointer) => Promise<EntityView>) | undefined }) {
  // Door 21: the shell's own open, which goes to a place of the app's. With none given, a record's float.
  const opener = useRef(open ?? ((r: Ref, at?: DOMRect) => f.open(r, at)));
  const [shown, setShown] = useState<Shown | null>(null);
  // What it was opened on, where focus comes back to. Kept past the close, which is when focus moves.
  const from = useRef<HTMLElement | null>(null);
  // Step 1.69: the record being looked at, and the box it is drawn in, which takes focus when the menu shuts.
  const [look, setLook] = useState<Look | null>(null);
  const lookBox = useRef<HTMLDivElement>(null);
  const shutLook = useCallback(() => setLook(null), []);
  const canLook = read !== undefined;
  /** Shows a record beside what names it, or at the press when no button does, like a Canvas's host an app marked. */
  const peekAt = (x: number, y: number) =>
    canLook && !phoneNow() ? (r: Ref, el: HTMLElement) => setLook({ ref: r, at: el.isConnected && el.matches(CLICKS) ? el.getBoundingClientRect() : DOMRect.fromRect({ x, y, width: 0, height: 0 }), from: from.current }) : null;
  const peeker = useRef(peekAt);

  useEffect(() => {
    const open = (e: MouseEvent) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      // A right click on the menu itself shows nothing more.
      if (t.closest("[data-wx-menu]")) {
        e.preventDefault();
        return;
      }
      // In a field, on selected text, and outside the shell, the browser's own menu. A press something else already took,
      // like a hold on a phone's corner, step 1.26, opens nothing.
      // Door 13: a field in a Canvas is a field too, so the field is read from the event's path, not its target.
      if (e.defaultPrevented || !t.closest(IN_SHELL) || typing(aimedAt(e)) || onSelected(e.clientX, e.clientY)) return;
      e.preventDefault();
      // Step 1.30: a finger's long press is timed by WX, below. The browser's own signal for it opens nothing more.
      if (e instanceof PointerEvent && e.pointerType === "touch") return;
      // Door 21: read while the event is being sent. Its path is empty after.
      const path = e.composedPath();
      from.current = elementsOn(path).find((el) => el instanceof HTMLButtonElement) ?? null;
      setShown({ at: { x: e.clientX, y: e.clientY }, ...menuFor(path, f, opener.current, peekAt(e.clientX, e.clientY)) });
    };
    document.addEventListener("contextmenu", open);
    return () => document.removeEventListener("contextmenu", open);
  });

  // Step 1.30, row S23: a phone's press and hold is its right click, timed here, on an iPhone and an Android phone alike.
  // A finger held still for HOLD_MENU_MS opens WX's menu where it is. Not in a field, on selected text, on the mic, or
  // on a corner. The click its release would make is dropped: the menu may be under the finger by then.
  const latest = useRef(f);
  useEffect(() => {
    latest.current = f;
    peeker.current = peekAt;
    opener.current = open ?? ((r: Ref, at?: DOMRect) => f.open(r, at));
  });
  useEffect(() => {
    let held: { id: number; x: number; y: number; timer: number; opened: boolean } | null = null;
    const end = () => {
      if (held) window.clearTimeout(held.timer);
      held = null;
    };
    // A browser can follow a lifted finger with a mouse press, a release, and a click, as for a tap. After a hold they
    // are dropped: the press would move focus out of the menu and shut it, and the click would press what is under it.
    const dropClick = () => {
      const kinds = ["mousedown", "mouseup", "click"] as const;
      const drop = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "click") stopDropping();
      };
      const stopDropping = () => {
        for (const k of kinds) window.removeEventListener(k, drop, true);
      };
      for (const k of kinds) window.addEventListener(k, drop, true);
      window.setTimeout(stopDropping, 400);
    };
    const down = (e: PointerEvent) => {
      end();
      const t = e.target;
      if (e.pointerType !== "touch" || !(t instanceof Element)) return;
      if (!t.closest(IN_SHELL) || t.closest("[data-wx-menu]") || t.closest(HELD_ELSEWHERE) || typing(aimedAt(e))) return;
      const h = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: 0, opened: false };
      // Door 21: the path, kept from the press. When the hold opens the menu the event is long sent, and its path empty.
      const path = e.composedPath();
      h.timer = window.setTimeout(() => {
        if (onSelected(h.x, h.y)) return;
        h.opened = true;
        from.current = elementsOn(path).find((el) => el instanceof HTMLButtonElement) ?? null;
        setShown({ at: { x: h.x, y: h.y }, ...menuFor(path, latest.current, opener.current, peeker.current(h.x, h.y)) });
      }, HOLD_MENU_MS);
      held = h;
    };
    const move = (e: PointerEvent) => {
      if (!held || e.pointerId !== held.id || held.opened) return;
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > HOLD_MENU_SLOP) end();
    };
    const up = (e: PointerEvent) => {
      if (!held || e.pointerId !== held.id) return;
      const opened = held.opened;
      end();
      if (opened) dropClick();
    };
    const cancel = (e: PointerEvent) => {
      if (held && e.pointerId === held.id) end();
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointermove", move, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", cancel, true);
    return () => {
      end();
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointermove", move, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", cancel, true);
    };
  }, []);

  // Where an item's act puts focus outside the menu, like the next pin when one is taken out, or a new note's words,
  // row S28. The menu takes focus back while it is still open, so this is where focus goes when it shuts. With no act
  // that moved it, focus goes back to what the menu was opened on.
  const moved = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!shown) return;
    moved.current = null;
    const seen = (e: FocusEvent) => {
      if (e.target instanceof HTMLElement && !e.target.closest("[data-wx-menu]")) moved.current = e.target;
    };
    document.addEventListener("focusin", seen, true);
    return () => document.removeEventListener("focusin", seen, true);
  }, [shown]);
  const back = () => (lookBox.current?.isConnected ? lookBox.current : moved.current?.isConnected ? moved.current : from.current?.isConnected ? from.current : null);

  // While it is open, Esc is the menu's, even pressed before focus has moved into it. So the float under it stays.
  useEffect(() => {
    if (!shown) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setShown(null);
    };
    document.addEventListener("keydown", esc, true);
    return () => document.removeEventListener("keydown", esc, true);
  }, [shown]);

  return (
    <>
      <PointMenu at={shown?.at ?? null} label={shown?.label ?? "The menu"} items={shown?.items ?? []} back={back} onClose={() => setShown(null)} />
      {look && read ? <Preview key={`${look.ref.app}/${look.ref.type}/${look.ref.id}`} look={look} read={read} onOpen={open ?? ((r, at) => f.open(r, at))} onClose={shutLook} box={lookBox} /> : null}
    </>
  );
}
