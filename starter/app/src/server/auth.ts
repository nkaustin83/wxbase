// Who a person is. better-auth keeps the accounts and the sign-ins, in the same database as the rest.
import { AsyncLocalStorage } from "node:async_hooks";
import { desktopSignIn } from "@wxbase/sign-in";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { headers } from "next/headers";
import { app } from "@/wx/app";
import { db, KIND, makeTables, missing } from "./db";
import { giveExamples } from "./jobs";
import { sendLink } from "./mail";
import { address, live, makers, notReady, notReadySays, secret } from "./settings";

/** Whether a mail was lost while one ask was answered. better-auth writes such a failure in its log and answers as if it had gone. */
const asking = new AsyncLocalStorage<{ mailLost: boolean }>();
const send = async (...mail: Parameters<typeof sendLink>) => {
  try {
    await sendLink(...mail);
  } catch (e) {
    const ask = asking.getStore();
    if (ask) ask.mailLost = true;
    throw e;
  }
};

/** A link of better-auth's, with the page of this app where it ends. Whoever asked for it has no say in that. */
const endsAt = (url: string, page: string) => {
  const link = new URL(url);
  link.searchParams.set("callbackURL", page);
  return link.href;
};

const make = () =>
  betterAuth({
    appName: app.name,
    baseURL: address,
    secret,
    database: { db: db(), type: KIND },
    emailAndPassword: {
      enabled: true,
      // On your own computer you are in at once. On the web an address is confirmed first, so nobody signs up as somebody else.
      requireEmailVerification: live,
      revokeSessionsOnPasswordReset: true,
      // The link goes by better-auth's own address, which looks whether it still works before it shows the page.
      sendResetPassword: ({ user, url }) => send(user.email, `Set a new password for ${app.name}`, "Open this link to set a new password. It works for one hour.", endsAt(url, "/new-password")),
      // On the web the page never says that an address has an account, since anyone could ask. It says that a mail is on its way, so one goes.
      onExistingUserSignUp: ({ user }) => send(user.email, `You have an account in ${app.name} already`, "Someone asked for an account with your address, and there is one. Sign in here. If you do not know its password, press I forgot my password there.", `${address}/sign-in?way=in`),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: live,
      autoSignInAfterVerification: true,
      // It ends on the first page, which says that the address is confirmed, or that the link no longer works.
      sendVerificationEmail: ({ user, url }) => send(user.email, `Confirm your email for ${app.name}`, "Open this link to confirm that this address is yours. It works for one hour.", endsAt(url, "/?confirmed")),
    },
    socialProviders: makers,
    // What goes wrong there is told on this app's own page, and not on a bare one of better-auth's.
    onAPIError: { errorURL: "/sign-in" },
    // Too many tries from one place are turned away. They are counted in the database, so the limit holds over more than one server.
    rateLimit: { enabled: true, storage: "database" },
    // Two apps on one computer share its cookies, whatever their ports. So each has a name of its own for them.
    advanced: { cookiePrefix: app.id },
    databaseHooks: { user: { create: { after: async (user) => giveExamples(user.id) } } },
    plugins: [desktopSignIn({ app: app.name })],
  });

type Auth = ReturnType<typeof make>;
const kept = globalThis as { __ready?: Promise<void> | undefined };
let made: Auth | undefined;
export function auth(): Auth {
  const no = notReady(missing());
  if (no.length) throw new Error(notReadySays(no));
  return (made ??= make());
}

/** Makes every table that is not there yet, once for each start. */
export function ready(): Promise<void> {
  kept.__ready ??= (async () => {
    await (await getMigrations(auth().options)).runMigrations();
    await makeTables();
  })().catch((e: unknown) => {
    kept.__ready = undefined;
    throw e;
  });
  return kept.__ready;
}

/** better-auth's own address: signing up, in and out, GitHub and Google, and the WX desktop window. */
export async function answer(request: Request): Promise<Response> {
  await ready();
  const ask = { mailLost: false };
  const said = await asking.run(ask, () => auth().handler(request));
  return ask.mailLost ? Response.json({ code: "MAIL_NOT_SENT", message: "The mail could not be sent." }, { status: 502 }) : said;
}

export type Me = { id: string; name: string; email: string; confirmed: boolean };
/** Who is signed in, by their own session, asked of the database each time. Null when nobody is. */
export async function whoIsIn(): Promise<Me | null> {
  // Read first: it is what tells Next.js to draw such a page for each visit, and never ahead of time.
  const asked = await headers();
  await ready();
  const user = (await auth().api.getSession({ headers: asked }))?.user;
  return user ? { id: user.id, name: user.name.trim() || user.email, email: user.email, confirmed: user.emailVerified } : null;
}

/** Whether the app has an account yet. Until then the page offers to make one first. */
export async function anyoneYet(): Promise<boolean> {
  await ready();
  return (await db().selectFrom("user").select("id").limit(1).execute()).length > 0;
}
