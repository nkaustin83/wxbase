import { useCallback, useEffect, useReducer, useRef } from "react";
import { useWholePixel } from "./whole-pixel";

/** Row P8: an image mark comes from the page's own origin, or a data address the app's build made. Any other draws nothing. */
export function ownOrigin(image: string, page: string = window.location.href): boolean {
  try {
    const url = new URL(image, page);
    return url.protocol === "data:" || url.origin === new URL(page).origin;
  } catch {
    return false;
  }
}

/**
 * An svg's words, sized to `side` pixels square, so a browser draws its vector at exactly that size and never scales a
 * drawing made at the file's own size. Planning's review, Dec 8: on Linux, a mark with width="32" in its file came out
 * soft at a ratio of 1.25, where its 40 device pixels need a drawing at 40. Null when the words are not an svg.
 */
export function svgAtSide(svg: string, side: number): string | null {
  const open = /<svg\b[^>]*>/i.exec(svg);
  if (!open) return null;
  const tag = open[0];
  const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag);
  const size = (name: string) => {
    const m = attr(name);
    return m ? Number.parseFloat(m[2] ?? m[3] ?? "") : Number.NaN;
  };
  const w = size("width");
  const h = size("height");
  let next = tag.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, "");
  // A file with a size and no viewBox keeps its drawing's scale through its size.
  if (!attr("viewBox") && w > 0 && h > 0) next = next.replace(/^<svg\b/i, `<svg viewBox="0 0 ${w} ${h}"`);
  next = next.replace(/^<svg\b/i, `<svg width="${side}" height="${side}"`);
  return svg.slice(0, open.index) + next + svg.slice(open.index + tag.length);
}

/**
 * An svg's words, read from its data address, with no request: row S10, no code in WX sends anything anywhere. Null for
 * any other address. A build that imports a small svg makes a data address of it, so an app's mark should be imported.
 */
export function svgOfData(image: string): string | null {
  const m = /^data:image\/svg\+xml((?:;[^,;]*)*),([\s\S]*)$/i.exec(image);
  if (!m) return null;
  try {
    return /;base64/i.test(m[1] ?? "") ? new TextDecoder().decode(Uint8Array.from(atob(m[2] ?? ""), (ch) => ch.charCodeAt(0))) : decodeURIComponent(m[2] ?? "");
  } catch {
    return null;
  }
}

/**
 * An app's mark as an image, in the rail's ink. Nate, Dec 8: "Lines needs its logo mark there, as an image that takes the
 * look's ink." Only its shape shows, filled with the rail's own color, so it follows the look and light or dark.
 *
 * Step 1.39, Lines' door missing item 7. The mark is drawn on a canvas exactly as many device pixels wide as the box,
 * the box starts on a whole device pixel, and the canvas is shown pixel for pixel, so each pixel of the drawing is one
 * pixel on the screen. The drawing keeps its own smoothing, so a 45 degree edge stays smooth. A CSS mask could not
 * promise that: measured in Chrome on Dec 8, a mask lost half a device pixel along an edge at a ratio of 1.5, and
 * blurred every edge at 1.25, wherever the box sat. A plain canvas did the same until it was shown pixel for pixel. So a
 * mark drawn on an 8 by 8 grid can be sharp wherever the box's side times the ratio is a multiple of 8, row P8. An svg
 * given as a data address is drawn from its words at that side, after planning's review found it soft at 1.25 on Linux.
 * Measured Dec 8: with Chrome's real scaling, as a screen at 125% or 150% has it, the box lands on a whole device pixel
 * and no edge is soft, in Chrome on Windows. Under the page's emulation on Linux, Chrome laid the page out in CSS pixels
 * and painted the ratio after, half a device pixel low, which no real screen does. So the check uses real scaling, and
 * with it planning's Linux run passed too, Dec 8.
 */
export function ImageMark({ image }: { image: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const loaded = useRef<HTMLImageElement | null>(null);
  // An svg's own words, and its drawing at the side the screen needs, made again when the side changes.
  const svg = useRef<string | null>(null);
  const sized = useRef<{ side: number; img: HTMLImageElement } | null>(null);
  const making = useRef<number | null>(null);
  // A drawing made at the screen's size, or an svg's words read, asks for the mark to be drawn again.
  const [made, remade] = useReducer((n: number) => n + 1, 0);

  const draw = useCallback(() => {
    const el = box.current;
    const c = canvas.current;
    const img = loaded.current;
    if (!el || !c) return;
    const ratio = window.devicePixelRatio || 1;
    // Step 1.78: a phone's rail starts shut, so the box has no width yet. It is drawn then too, at the width it will have,
    // so the mark is there in the first frame the rail shows. It was drawn only after the rail opened, a frame or more late.
    const width = el.getBoundingClientRect().width || Number.parseFloat(getComputedStyle(el).width) || 0;
    const side = Math.round(width * ratio);
    if (c.width !== side) c.width = side;
    if (c.height !== side) c.height = side;
    const g = c.getContext("2d");
    if (!g) return;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, side, side);
    // An svg is drawn at exactly the side the screen needs. Until that drawing is made, the image as loaded stands in.
    const words = svg.current;
    if (words && sized.current?.side !== side && making.current !== side) {
      const at = svgAtSide(words, side);
      if (at) {
        making.current = side;
        const url = URL.createObjectURL(new Blob([at], { type: "image/svg+xml" }));
        const next = new Image();
        next.src = url;
        next
          .decode()
          .then(() => {
            if (making.current !== side) return;
            sized.current = { side, img: next };
            making.current = null;
            remade();
          })
          .catch(() => {
            making.current = null;
          })
          .finally(() => URL.revokeObjectURL(url));
      }
    }
    const best = sized.current?.side === side ? sized.current.img : img;
    if (!best) return;
    // Says which drawing is on the canvas, for the check: the svg drawn at this side, or the image as loaded.
    c.dataset["drawnAt"] = best === img ? "" : String(side);
    if (best !== img) {
      g.drawImage(best, 0, 0, side, side);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = getComputedStyle(el).color;
      g.fillRect(0, 0, side, side);
      return;
    }
    // Contained, as a mask's contain was: the whole image fits the box, centered. An svg with no size is taken as square.
    const w = img.naturalWidth || 1;
    const h = img.naturalHeight || w;
    const k = Math.min(side / w, side / h);
    g.drawImage(img, (side - w * k) / 2, (side - h * k) / 2, w * k, h * k);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = getComputedStyle(el).color;
    g.fillRect(0, 0, side, side);
  }, []);

  useWholePixel(box, draw);
  useEffect(() => {
    if (made) draw();
  }, [made, draw]);

  useEffect(() => {
    loaded.current = null;
    svg.current = null;
    sized.current = null;
    making.current = null;
    draw();
    if (!ownOrigin(image)) return;
    let live = true;
    // An svg's words, read from its data address, so it can be drawn at the screen's size. A file's address draws as loaded.
    const words = svgOfData(image);
    if (words) {
      svg.current = words;
      remade();
    }
    const img = new Image();
    img.src = image;
    img
      .decode()
      .then(() => {
        if (!live) return;
        loaded.current = img;
        draw();
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [image, draw]);

  return (
    <span ref={box} aria-hidden="true" data-mark="" data-mark-image={image} className="block size-[var(--wx-mark-box)] shrink-0">
      <canvas ref={canvas} className="block size-full [image-rendering:pixelated]" />
    </span>
  );
}
