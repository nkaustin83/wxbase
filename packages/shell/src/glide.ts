// Row L6: motion answers an action, it is short, and with reduced motion there is none. What moved glides from where it was to where it is.

/**
 * Step 2.55, Nate's pick on one-motion: one set. The time and the curve are the token sheet's, so a card and a Flow's item travel as the rail
 * and a pane do. For a person who asks for no motion the sheet says nothing at all, and nothing glides. A tool that packs an app's styles
 * may write 240ms as .24s, so both are read.
 */
export function travels(): { duration: number; easing: string } | null {
  const sheet = getComputedStyle(document.documentElement);
  const said = sheet.getPropertyValue("--wx-move").trim();
  const duration = Number.parseFloat(said) * (said.endsWith("ms") ? 1 : 1000);
  return duration > 0 ? { duration, easing: sheet.getPropertyValue("--wx-ease-out").trim() || "ease-out" } : null;
}

const rectsOf = (box: HTMLElement | null, mark: string): Map<string, DOMRect> => new Map([...(box?.querySelectorAll<HTMLElement>(`[${mark}]`) ?? [])].map((el) => [el.getAttribute(mark) ?? "", el.getBoundingClientRect()]));
const inWindow = (r: DOMRect) => r.bottom > 0 && r.top < window.innerHeight;

/**
 * Step 2.52: a glide for things that change place. `from` is called before the change, and `to` once it is drawn. A thing that is still
 * moving goes on from where it is seen, so a second change is never a jump. What is off the screen before and after stays still.
 */
export function glider(mark: string) {
  let was: Map<string, DOMRect> | null = null;
  return {
    from(box: HTMLElement | null) {
      was = travels() && rectsOf(box, mark);
    },
    to(box: HTMLElement | null) {
      const before = was;
      const how = travels();
      was = null;
      if (!before || !how) return;
      const moved = [...(box?.querySelectorAll<HTMLElement>(`[${mark}]`) ?? [])].flatMap((el) => {
        const old = before.get(el.getAttribute(mark) ?? "");
        const now = el.getBoundingClientRect();
        const by = old ? { x: old.left - now.left, y: old.top - now.top } : { x: 0, y: 0 };
        return old && (Math.abs(by.x) > 1 || Math.abs(by.y) > 1) && (inWindow(old) || inWindow(now)) ? [{ el, by }] : [];
      });
      for (const { el, by } of moved) el.animate([{ transform: `translate(${by.x}px, ${by.y}px)` }, { transform: "none" }], how);
    },
  };
}
