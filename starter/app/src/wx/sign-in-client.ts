"use client";
import { createAuthClient } from "better-auth/client";

export const authClient = createAuthClient();

/** What went wrong, in plain words. The codes are better-auth's own. */
const WORDS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password do not match.",
  INVALID_EMAIL: "That is not a whole email address.",
  USER_ALREADY_EXISTS: "There is an account with that email already. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "There is an account with that email already. Sign in instead.",
  PASSWORD_TOO_SHORT: "That password is too short. Use 8 characters or more.",
  PASSWORD_TOO_LONG: "That password is too long. 128 characters is the most.",
  INVALID_TOKEN: "That link is too old, or was used already.",
  MAIL_NOT_SENT: "The mail could not be sent. Try again in a while.",
};
export type Failed = { code?: string | undefined; status?: number | undefined };
export const inWords = (e: Failed): string => WORDS[e.code ?? ""] ?? (e.status === 429 ? "Too many tries. Wait a minute, then try again." : e.status === 403 ? "This page is not at the app's own address. Open the one the terminal shows." : "The app did not answer. Try again.");

export async function signOut() {
  await authClient.signOut();
  location.assign("/sign-in");
}
