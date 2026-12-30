// @wxbase/tokens
// The looks, and the one place raw colors and sizes live. Everything else uses var(--wx-*).
// A page picks its look, mode, and spacing with three attributes on <html>: data-look, data-mode, data-spacing.
import served from "../fonts.json";
import seshmClassic from "../themes/seshm-classic.json";
import vanilla from "../themes/vanilla.json";
import { type Colors, Theme } from "./theme";

export { firstLook, firstLookHash, firstLookTag, type FirstLookTag, type OwnMode } from "./first-look";
export { Colors, FontStack, Hex, Px, Shadow, Theme } from "./theme";

/**
 * Every look, vanilla first. The theme schema checks each file in pnpm check, row L2, so the page ships
 * plain data and no schema code.
 */
export const looks = [vanilla, seshmClassic] as readonly Theme[];
export const lookIds = looks.map((t) => t.id);

const ROLES = { ui: "interface", display: "title", num: "number" } as const;
const familyOf = (stack: string) => (/^\s*'([^']+)'|^\s*([^,]+)/.exec(stack) ?? []).slice(1).find(Boolean)?.trim() ?? stack;

/**
 * Row L2: every font a look changes is fitted to vanilla's width by the font tool, from the files this package serves.
 * A font the base's looks already use is fitted to vanilla's font for one role. An app's look may use it in that role.
 * So may a font the base serves for an app's look, by its role in fonts.json, like Geist Mono for numbers. Nate, Dec 8:
 * "Add Geist Mono to the fonts the base serves, fitted for numbers by the font tool, row L2, so an app's look may name it."
 */
const fittedTo = (() => {
  const [plain] = looks;
  const fits = new Map<string, string>();
  if (!plain) return fits;
  for (const f of served.faces as { family: string; fitFor?: string }[]) {
    if (f.fitFor && f.fitFor in ROLES) fits.set(f.family, familyOf(plain.type[f.fitFor as keyof typeof ROLES]));
  }
  for (const t of looks.slice(1)) {
    for (const role of Object.keys(ROLES) as (keyof typeof ROLES)[]) {
      const family = familyOf(t.type[role]);
      if (family !== familyOf(plain.type[role])) fits.set(family, familyOf(plain.type[role]));
    }
  }
  return fits;
})();

/**
 * What is wrong with an app's own look, in plain words, as the base's check reads its own theme files. Lines' words on
 * the door missing list, Dec 8: "An app cannot add its own theme without editing tokens." Row P8: a theme file is a door.
 * The file must be a theme, row L2. Its id must be its own. Each font it changes must be one the base serves and has
 * fitted for that role, so the look moves nothing. An app's own font file is not a door yet.
 */
export function lookProblems(raw: unknown, base: readonly Theme[] = looks): string[] {
  const r = Theme.safeParse(raw);
  if (!r.success) return r.error.issues.map((i) => `${i.path.join(".") || "the file"}: ${i.message}.`);
  const t = r.data;
  const out: string[] = [];
  if (base.some((b) => b.id === t.id)) out.push(`The look ${t.id} is already there. Give the app's look an id of its own.`);
  const [plain] = looks;
  for (const [role, word] of Object.entries(ROLES) as [keyof typeof ROLES, string][]) {
    const family = familyOf(t.type[role]);
    const target = plain ? familyOf(plain.type[role]) : family;
    if (family === target || fittedTo.get(family) === target) continue;
    out.push(fittedTo.has(family)
      ? `${t.name} uses ${family} as its ${word} font. The base fits ${family} to vanilla's ${fittedTo.get(family)}, not to ${target}, so the look would move the frame. Use ${target}, or a font the base fits for that role.`
      : `${t.name} uses ${family} as its ${word} font, and the base does not serve or fit it. Use a font the base serves: an app's own font file is not a door yet.`);
  }
  return out;
}

/**
 * The base's looks, then the app's own, each checked. Row L1, Nate: "each projects current styling as thematic
 * options". Pass the result to tokensCss, to the shell's settings, and to its Settings panel. Throws, in plain words,
 * on a look that fails, so a bad look never reaches a page.
 */
export function lookSet(own: readonly unknown[] = []): readonly Theme[] {
  const all: Theme[] = [...looks];
  for (const raw of own) {
    const problems = lookProblems(raw, all);
    if (problems.length) throw new Error(`An app's look fails:\n  ${problems.join("\n  ")}`);
    all.push(Theme.parse(raw));
  }
  return all;
}
export const modes = ["light", "dark"] as const;
export type Mode = (typeof modes)[number];

/**
 * Where a phone ends: the concept page's 760px. Code that must know reads it here. The same number is the desk
 * breakpoint in tailwind.css, because a media query cannot read a variable. A test holds the two together.
 */
export const breakpoints = {
  desk: "761px",
  /**
   * Row S16, Dec 4: what is on the stage reflows by the stage's width, not the window's. Nate: "At that width it should
   * take the phone's form." So a stage no wider than a phone gets the phone's form, wherever it is. The Brief's two
   * columns need a 692px stage, measured under both looks with the worst case on, so the phone's width leaves room.
   * The same number is --container-wide in tailwind.css, and a test holds the two together.
   */
  stage: "761px",
} as const;

/** Spacing is a setting, the same under every look. Row L1. */
export const spacings = {
  comfortable: ["4px", "8px", "12px", "16px", "24px", "32px", "48px"],
  compact: ["2px", "4px", "8px", "12px", "16px", "24px", "32px"],
} as const;
export type Spacing = keyof typeof spacings;

/** Text sizes, as steps of the base size. The same under every look, so switching looks moves nothing. Row L2. */
const sizes = {
  base: "14px",
  line: "1px",
  // About 65 characters of body text. Set from the base size, not in ch, because ch follows the font, and a look must move nothing.
  measure: "calc(var(--wx-base) * 39)",
  leading: "1.5",
  // The focus ring, row L3 as amended Dec 4: two-tone, an ink ring with a paper gap, in the look's text color.
  // A theme does not set it. It follows each look's own text and page colors.
  "focus-ink": "var(--wx-text)",
  "focus-paper": "var(--wx-bg)",
  "focus-width": "2px",
  "focus-gap": "2px",
  // Motion, row L6 as amended Dec 3: it answers an action, it is short, and it eases out, never in.
  // A press answers in 160ms. A fold or a float opens in 180ms. What travels takes 240ms: a pane, the rail, a card, a Flow's item. Nate's
  // pick on one-motion, Dec 29: one set. For a person who asks for no motion all three are nothing, said once, in tokensCss.
  "ease-out": "cubic-bezier(0.23, 1, 0.32, 1)",
  press: "160ms",
  open: "180ms",
  move: "240ms",
  // The shell frame's fixed widths, from the concept page. The same under every look, so a look moves nothing. Row L2.
  "rail-width": "216px",
  "pane-width": "344px",
  // A field's text on a touch screen. Below 16px a phone zooms the page into the field. From the mobile-native skill.
  "field-text": "max(16px, 1em)",
  // The least a finger needs to press, on a phone, under either spacing. Nate's note on fixes-rows, Dec 7, second round:
  // "each number and Open the glance have a press area at least 32 px tall, and no press area covers another control."
  // His first round asked 44 px in a line that kept its height, which squeezed the control under it.
  "press-area": "32px",
  // An icon, from @wxbase/ui's Icon. Nate, Dec 8: HugeIcons, the base's first set. About 18px at the base size.
  icon: "calc(var(--wx-base) * 1.29)",
  // An app's image mark in the rail. Nate's answer on mark-box-compact, Dec 8: "32 px under both spacings". A mark drawn
  // on an 8 by 8 grid can be sharp where this side times the pixel ratio is a multiple of 8: at 1, 1.25, 1.5, and 2. Row P8.
  "mark-box": "32px",
  // Step 1.42: in the side pane, which scrolls as a whole, the most a talk with the agent's lines, or Save's form, take
  // before they scroll on their own: most of the screen, less the talk's head.
  "pane-cap": "calc(-1 * var(--wx-space-7) + 60dvh)",
  // Step 1.30, his note on fixes-rows: "a pill is never wider than the strip less 32 px, so the next pill's number always
  // shows." The room a pill leaves.
  "next-pill": "32px",
  // Step 2.27: the solid part of a fade's mask. A mask reads only how solid it is, so no one ever sees this color.
  "fade-ink": "#000",
  // The paper under a drawing with nothing behind its lines, light in a dark look too. Step 2.21.
  "picture-paper": "#fff",
  // One line of the words around it, and one letter's room in a drawing made of letters. Each follows the font where it is used.
  "one-line": "1lh",
  "one-letter": "1ch",
  "text-xs": "calc(var(--wx-base) * .79)",
  "text-sm": "calc(var(--wx-base) * .86)",
  "text-md": "var(--wx-base)",
  "text-lg": "calc(var(--wx-base) * 1.14)",
  "text-xl": "calc(var(--wx-base) * 1.43)",
  "text-2xl": "calc(var(--wx-base) * 1.86)",
};

/** The shell's fixed widths, as numbers, for code that drags them. Row S16. They come from the same tokens. */
export const frameWidths = { rail: Number.parseFloat(sizes["rail-width"]), pane: Number.parseFloat(sizes["pane-width"]) } as const;

/** bg2 becomes bg-2, railText2 becomes rail-text-2. */
export const tokenName = (key: string): string => `--wx-${key.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase()}`;

const block = (selector: string, vars: Record<string, string>, extra = "") =>
  `${selector}{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v};`)
    .join("")}${extra}}`;

/** A color a look may leave out, and what it draws then. Written for every look and mode, so none takes another look's. */
const FALLS_BACK = { proposalBorder: "yours" } as const;
const colorVars = (c: Colors) =>
  Object.fromEntries([...Object.entries(FALLS_BACK).map(([k, to]) => [tokenName(k), `var(${tokenName(to)})`]), ...Object.entries(c).map(([k, v]) => [tokenName(k), v])]) as Record<string, string>;

const lookVars = (t: Theme) => ({
  "--wx-font-ui": t.type.ui,
  "--wx-font-display": t.type.display,
  "--wx-font-num": t.type.num,
  "--wx-label-weight": t.type.labelWeight,
  "--wx-label-track": t.type.labelTrack,
  "--wx-radius": t.corners.radius,
  "--wx-radius-lg": t.corners.radiusLg,
});

const spaceVars = (s: Spacing) => Object.fromEntries(spacings[s].map((v, i) => [`--wx-space-${i + 1}`, v]));

/** The whole token sheet as CSS, for the base's looks or a lookSet with an app's own. Vanilla, light, and comfortable are the defaults on :root. */
export function tokensCss(set: readonly Theme[] = looks): string {
  const [first] = set;
  if (!first) throw new Error("No look is defined.");
  const out = [
    block(":root", { ...Object.fromEntries(Object.entries(sizes).map(([k, v]) => [`--wx-${k}`, v])), ...spaceVars("comfortable"), ...lookVars(first), ...colorVars(first.light) }, "color-scheme:light;"),
    block('[data-spacing="compact"]', spaceVars("compact")),
  ];
  for (const t of set) {
    out.push(block(`[data-look="${t.id}"]`, lookVars(t)));
    for (const m of modes) out.push(block(`[data-look="${t.id}"][data-mode="${m}"]`, colorVars(t[m]), `color-scheme:${m};`));
  }
  out.push(`@media (prefers-reduced-motion:reduce){${block(":root", { "--wx-press": "0ms", "--wx-open": "0ms", "--wx-move": "0ms" })}}`);
  return out.join("\n");
}
