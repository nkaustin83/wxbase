// What the app reads from .env.local, and what has to be there before strangers use it.
import { app } from "@/wx/app";

const env = process.env;
/** Built and started, as on a host. `npm run dev` is not. */
export const live = env.NODE_ENV === "production";

/** The app's own address. Sign-ins and every call are taken from a page at this address and from no other. `npm run dev` gives it. */
export const address = (env.BETTER_AUTH_URL || (live ? "" : `http://localhost:${env.PORT || 3000}`)).replace(/\/+$/, "");
export const origin = URL.canParse(address) ? new URL(address).origin : "";
export const secret = env.BETTER_AUTH_SECRET ?? "";
export const mailKey = env.RESEND_API_KEY ?? "";
export const mailFrom = env.MAIL_FROM ?? "";
/** Without a key no mail is sent. The link that would be in it is printed where the app runs, and the page says so. */
export const mails = Boolean(mailKey && mailFrom);

/** Another way to sign in is there when both of its keys are, and else it is not shown. */
const pair = (id: string, secret: string) => (env[id] && env[secret] ? { clientId: env[id], clientSecret: env[secret] } : undefined);
const github = pair("GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET");
const google = pair("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
export const makers = { ...(github ? { github } : {}), ...(google ? { google } : {}) };
export const ways = [...(github ? [{ id: "github", name: "GitHub" }] : []), ...(google ? [{ id: "google", name: "Google" }] : [])];

/** Nothing a person types goes anywhere but this computer. The sign-up page says so, and only while it is true. */
export const staysHere = !live && !mails && !ways.length;

const local = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(address);

/** What is missing before strangers use the app, in words. With any of these it does not start. `database` is what db.ts is missing. */
export function notReady(database: string | null): string[] {
  if (!live) return [];
  const no = database ? [database] : [];
  if (!origin) no.push("BETTER_AUTH_URL is not set. It is the app's own address, like https://app.example.com.");
  else if (!address.startsWith("https://") && !local) no.push("BETTER_AUTH_URL has to begin with https. Without it, a password can be read on its way.");
  if (secret.length < 32) no.push("BETTER_AUTH_SECRET is not set, or is too short. Make one: node tools/secret.mjs");
  else if (secret.startsWith("local-")) no.push("BETTER_AUTH_SECRET is the one this app was made with. Make a new one for the web: node tools/secret.mjs");
  if (!mails) no.push("RESEND_API_KEY and MAIL_FROM are not set. Without mail nobody can confirm an address or set a new password.");
  return no;
}

export const notReadySays = (no: readonly string[]) => [`${app.name} is not ready for the web, so it does not start.`, ...no.map((n) => `  - ${n}`), "README.md has the whole list, under Before it goes on the web."].join("\n");
