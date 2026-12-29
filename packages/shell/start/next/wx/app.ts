import type { OwnMode } from "@wxbase/tokens";

/**
 * Your app, as WX names it. Set these four first.
 * What a person marks and picks is kept under `id`, so choose it once. Give APP in engine.ts the same word.
 */
export const app = {
  id: "your-app",
  name: "Your app",
  /** A few words under the name. */
  scope: "What it is for",
  /** One letter, at the top of the rail. */
  mark: "Y",
};

/**
 * Do your old pages keep light or dark in the browser's storage? Then give their key and their words here, and both sides have one:
 *
 *   { key: "your.theme", light: "day", dark: "night", system: null }
 *
 * `system` is their word for a person who goes by the computer, or null when they keep nothing for that person.
 */
export const ownMode: OwnMode | undefined = undefined;
