/** Joins class names, skipping the empty ones. A class passed in adds to a part's own. It does not replace one. */
export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(" ");
