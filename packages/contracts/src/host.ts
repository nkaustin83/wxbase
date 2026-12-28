// Release 0.11.0, rows A10, H3 and P5: what an app's page and the desktop window say to each other. The page's half is here and in the
// seam, and it is public. The window itself is not, yet. In a browser there is no window: nothing here runs, and an app changes nothing.
//
// A page can say eight things and no more. No part of them names a program, a flag or a path of the person's computer. The window
// knows an app by its tab, so nothing here says which app it is.
import { z } from "zod";
import { Id, Words } from "./base";

/** One thing the agent is looking at, by name, with its words. Row A15: only what a chip over the ask box names. */
export type HostShow = { name: string; text: string };

/** From the page to the window. */
export type ToHost =
  /** An ask on the person's own plan. The window sends it only when a person pressed or typed in this tab in the last few seconds. */
  | { say: "ask"; turn: string; talk: string; words: string; shows: HostShow[] }
  | { say: "stop"; turn: string }
  /** A page that loaded again asks for the rest of a turn. */
  | { say: "pickUp"; turn: string }
  /** What the app's tab shows: how many things wait on the person, the first of them in one line, and whether it is at work. */
  | { say: "tell"; waits: number; first?: string; working: boolean }
  /** Opens the window's own menu of who answers. The page can't pick. */
  | { say: "choose" }
  /**
   * Opens the mic of the computer's own voice typing, in the field this page has the cursor in. The window does it only for the tab in
   * front, while WX has the focus, and only after a press of the person's. `stop`: the person let go, so the mic is shut.
   */
  | { say: "hear"; stop?: true }
  /** Opens a path of this app's own address in the person's browser, to sign in. */
  | { say: "signIn"; path: string }
  /** How the trade of its code went, at the app's own server. The browser's last page says it, and nothing else hangs on it. */
  | { say: "signedIn"; ok: boolean };

/** Tokens, as the tool on the person's plan counts them: what it read for one ask, and what it wrote. */
export const Used = z.object({ read: z.int().nonnegative(), wrote: z.int().nonnegative() });
export type Used = z.infer<typeof Used>;

/**
 * Who answers asks in this app. A name is a plan of the person's own, like Claude Code. Null is the app's own agent, if it has one.
 * "nobody" is no agent at all, by the person's pick: only the app's own named actions work.
 */
export const HostWho = z.union([z.object({ name: Words }), z.literal("nobody")]).nullable();
export type HostWho = z.infer<typeof HostWho>;

/**
 * How a turn ended. `broke` and `not sent` say why. `by` names who answered it. `gone`: the window does not hold that turn, so the page
 * asks the app's own agent for it, or says that it was cut off.
 */
export const HostEnd = z.object({ turn: Id, end: z.enum(["done", "stopped", "broke", "not sent", "gone"]), by: Words.optional(), why: Words.optional(), used: Used.optional() });
export type HostEnd = z.infer<typeof HostEnd>;

/** From the window to the page. */
export const FromHost = z.union([
  z.object({ who: HostWho }),
  /** `at`: how many letters of the answer came before this piece. */
  z.object({ turn: Id, at: z.int().nonnegative(), piece: z.string() }),
  HostEnd,
  /** The person pressed the key for talking, from any program. The page puts its cursor in the ask box, and says `hear`. */
  z.object({ talk: z.literal(true) }),
  /** The computer's own bar for voice typing is on the screen, or gone. While it is there, Escape is for it, and not for the page. */
  z.object({ bar: z.boolean() }),
  z.object({ signIn: z.literal("opened") }),
  /** For the page to trade for a sign-in at its own server. It works once, and for a minute. */
  z.object({ signIn: z.literal("code"), code: Words, secret: Words }),
  z.object({ signIn: z.literal("no"), why: Words }),
]);
export type FromHost = z.infer<typeof FromHost>;

/** What the window puts in a page of an app the person added, as `window.wxHost`. */
export type WxHost = { readonly v: number; say(m: ToHost): Promise<unknown>; hear(tell: (m: unknown) => void): () => void };
