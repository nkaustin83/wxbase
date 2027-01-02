/**
 * Step 2.65: whether nobody holds the keyboard, near this. A press may take its own button off the page, and then the keyboard would start
 * again from the top. Safari gives a pressed button no focus and hands it to what lies round it, so that counts as nobody too.
 */
export function keyboardIsFree(near: Element | null | undefined): boolean {
  const on = document.activeElement;
  return !on || on === document.body || (!!near && on !== near && on.contains(near));
}
