/**
 * Step 2.25, row S14, his pick on phone-row-shade: a row that scrolls sideways says that more of it follows. It carries
 * `data-more` while any of it lies past its right edge, and the look shades that edge. Returns the stop, so a row hands
 * `moreRef` to React as its ref. Step 2.21: `data-more-below` says the same of its end. Step 2.30:
 * `data-more-before` says it of its left edge, once the row is scrolled. Step 2.33: `data-more-above` says it of its top.
 */
export function moreRight(row: HTMLElement): () => void {
  // A part of a pixel is a rounding, and nothing a person could scroll to.
  const tell = () => {
    row.toggleAttribute("data-more", row.scrollWidth - row.clientWidth - row.scrollLeft > 1);
    row.toggleAttribute("data-more-before", row.scrollLeft > 1);
    row.toggleAttribute("data-more-above", row.scrollTop > 1);
    row.toggleAttribute("data-more-below", row.scrollHeight - row.clientHeight - row.scrollTop > 1);
  };
  const size = new ResizeObserver(tell);
  size.observe(row);
  // A pin added, taken out or renamed changes how far the row goes, and not the row's own size.
  const names = new MutationObserver(tell);
  names.observe(row, { childList: true, subtree: true, characterData: true });
  row.addEventListener("scroll", tell, { passive: true });
  tell();
  return () => {
    size.disconnect();
    names.disconnect();
    row.removeEventListener("scroll", tell);
  };
}

/**
 * It as a ref. One for the life of the page: a new function on each draw made React stop the old one and start another, so each
 * draw of the page built two observers again for every table, code block and picture, and read the layout. Step 2.29. The React
 * Compiler kept them, and an app may build without it.
 */
export const moreRef = (el: HTMLElement | null) => (el ? moreRight(el) : undefined);
