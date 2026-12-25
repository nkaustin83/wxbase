// The theme file format. Row L2: a theme is paint, and it moves nothing.
// A theme file holds plain values only: colors, fonts, corners, and the label's weight and tracking.
// No layout key, no size that moves things, and no var(), calc(), or url() in any value.
// Spacing and text size are settings, the same under every look. Row L1.
import { z } from "zod";

const plain = (re: RegExp, what: string) => z.string().regex(re, `must be ${what}, a plain value`);

/** A color: #RRGGBB, or #RRGGBBAA. */
export const Hex = plain(/^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/, "a hex color like #1A1814");

/** A length in pixels, like 4px. */
export const Px = plain(/^\d+(\.\d+)?px$/, "a length in px");

/** A font stack: quoted family names, single-word names, and generic keywords, separated by commas. */
const family = String.raw`'[A-Za-z0-9 ]+'|[A-Za-z][A-Za-z0-9-]*`;
export const FontStack = plain(new RegExp(`^(${family})(, ?(${family}))*$`), "a font stack like 'Geist', system-ui, sans-serif");

/** A shadow: one or more layers of x, y, blur, and an rgba color. */
const layer = String.raw`-?\d+(px)? -?\d+(px)? \d+(px)?( \d+(px)?)? rgba\(\d{1,3}, ?\d{1,3}, ?\d{1,3}, ?(0|1|0?\.\d+)\)`;
export const Shadow = plain(new RegExp(`^${layer}(, ?${layer})*$`), "a shadow like 0 1px 3px rgba(0,0,0,.2)");

/**
 * Every color a look must set. The names are the theme contract, from the concept page.
 * No focus color: the focus ring is the look's text color with a paper gap, in every look. Row L3, amended Dec 4.
 */
const colorSet = z.strictObject({
  bg: Hex,
  bg2: Hex,
  surface: Hex,
  border: Hex,
  border2: Hex,
  text: Hex,
  text2: Hex,
  text3: Hex,
  accent: Hex,
  onAccent: Hex,
  mark: Hex,
  /** Caution. */
  attn: Hex,
  /** The count. Row L7 keeps it for things that are yours to act on. */
  attnDot: Hex,
  /** The color that means "yours to act on". Row L7. */
  yours: Hex,
  /**
   * A proposal's border. A look that leaves it out draws it in yours. Step 2.15, Lines' door 19: "An app can change it only
   * by changing yours, which also marks everything that is yours to act on." It marks the same thing, so row L7 holds it too.
   */
  proposalBorder: Hex.optional(),
  good: Hex,
  bad: Hex,
  info: Hex,
  railBg: Hex,
  railText: Hex,
  railText2: Hex,
  railBorder: Hex,
  shadow: Shadow,
});

/** Row L7, amended Dec 4: the color for yours to act on is never the value of caution, failure, good, or info. The count's color is held to the same rule. */
const BLUES = ["yours", "attnDot", "proposalBorder"] as const;
const OTHERS = { attn: "caution", bad: "failure", good: "good", info: "info" } as const;
export const Colors = colorSet.superRefine((c, ctx) => {
  for (const blue of BLUES) {
    for (const [key, word] of Object.entries(OTHERS)) {
      if (c[blue]?.toUpperCase() === c[key as keyof typeof OTHERS].toUpperCase()) {
        ctx.addIssue({ code: "custom", path: [blue], message: `${blue} is the same color as ${word}. Yours to act on never shares a color` });
      }
    }
  }
});
export type Colors = z.infer<typeof Colors>;

export const Theme = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, "must be lowercase words joined by dashes"),
  name: z.string().trim().min(1),
  /** Where the values were read from. */
  from: z.string().trim().min(1),
  type: z.strictObject({
    ui: FontStack,
    display: FontStack,
    num: FontStack,
    /** Labels stay in sentence case under every look. Row L8. Only their weight and tracking change. */
    labelWeight: z.enum(["400", "500", "600", "700"]),
    labelTrack: plain(/^-?(0|0?\.\d+)em$/, "a tracking in em, like 0 or .02em"),
  }),
  corners: z.strictObject({ radius: Px, radiusLg: Px }),
  light: Colors,
  dark: Colors,
});
export type Theme = z.infer<typeof Theme>;
