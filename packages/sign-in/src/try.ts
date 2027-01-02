// One try to sign in from the desktop window, as it stands in the address the window opened. The page and the server both read it here.

/** 32 random bytes, or a SHA-256, written in base64url. */
export const isToken = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_-]{43}$/.test(s);

export type Try = { port: number; state: string; challenge: string };

/** The four fields the window put on the address. Null when one is missing, is there twice, or is not in its shape. */
export function readTry(search: string): Try | null {
  const q = new URLSearchParams(search);
  const one = (name: string) => (q.getAll(name).length === 1 ? (q.get(name) ?? "") : "");
  const [state, challenge] = [one("state"), one("code_challenge")];
  const port = /^[1-9]\d{3,4}$/.test(one("port")) ? Number(one("port")) : 0;
  return one("v") === "1" && port >= 1024 && port <= 65535 && isToken(state) && isToken(challenge) ? { port, state, challenge } : null;
}

/** The same four fields again, and nothing else. A way of signing in that was named is gone, so coming back starts no second trip. */
export const searchOf = ({ port, state, challenge }: Try): string => `?${new URLSearchParams({ v: "1", port: String(port), state, code_challenge: challenge })}`;

/** Six digits that the window shows too, so a person can see that this page is about their own press. They are no proof. */
export function numberOf(challenge: string): string {
  const [a = 0, b = 0, c = 0, d = 0] = Array.from(atob(challenge.slice(0, 8).replaceAll("-", "+").replaceAll("_", "/")), (x) => x.charCodeAt(0));
  const six = String((((a << 24) | (b << 16) | (c << 8) | d) >>> 0) % 1_000_000).padStart(6, "0");
  return `${six.slice(0, 3)} ${six.slice(3)}`;
}

/** The way back to the window. It is made from a number, so it leads to this computer and to nowhere else. `from` is this app's own address,
 *  by its server's word: another app in the window can send its person here, and by this the window sees that the code is not that app's. */
export const wayBack = ({ port, state }: Try, from: string, said: { code: string } | { error: "no" }): string => `http://127.0.0.1:${port}/signed-in?${new URLSearchParams({ ...said, state, from })}`;

/** Every refusal, in the words a person reads. */
export const SAYS = {
  notWhole: "A part of this page's address is missing. Go back to WX and press sign in again.",
  tooOld: "This page is too old. Go back to WX and press sign in again.",
  ranOut: "That sign-in ran out. Press sign in again.",
  switchedOff: "This account is switched off.",
  notAnswered: "The app did not answer. Load this page again.",
} as const;
