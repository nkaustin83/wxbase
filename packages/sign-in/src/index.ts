// @wxbase/sign-in
// An app's half of signing in from the desktop window, for an app on better-auth. The other half is the page, in ./page.
//
// A person is signed in in their own browser. The page there names the account and asks for a yes, and the tab in the window gets a
// sign-in of its own. Three things are made here, in this order:
//
//   1. the ask    made when the page opens. It ties one page to one account and one try. It gives nobody a code.
//   2. the code   made by a press of Yes and by nothing else. It lives 60 seconds and works once.
//   3. the trade  of that code, with the window's secret, for a new sign-in.
//
// Asks and codes stand in better-auth's own table of verifications, by their SHA-256 only. So an app adds no table.
import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint, getSessionFromCtx } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { constantTimeEqual } from "better-auth/crypto";
// By the package's own name, so a server that runs on Node alone can load it too. Node finds no file without its ending.
import { isToken, readTry, SAYS, type Try, wayBack } from "@wxbase/sign-in/try";

const ASK_MS = 10 * 60_000;
const CODE_MS = 60_000;
const ASK = "desktop-sign-in-ask:";
const CODE = "desktop-sign-in-code:";

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const makeToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const sha = async (text: string) => base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));

/**
 * A call from a page of the app's own, in JSON. better-auth's own check is not enough: it lets every trusted origin through, and it
 * does not run when no cookie is sent. A form on another site can't send JSON, and a script there can't send this origin.
 */
function fromOwnPage(request: Request | undefined, base: string): request is Request {
  return request?.headers.get("origin") === new URL(base).origin && /^application\/json\s*(;|$)/i.test(request.headers.get("content-type") ?? "");
}

export type DesktopSignIn = {
  /** The app's name, as a person knows it. The page says it. */
  app: string;
  /** Where the three calls are, under better-auth's own address. Left out, it is `/desktop-sign-in`. */
  path?: string;
  /** Whether an account may not sign in any more. An account that better-auth's admin plugin has banned is refused without this. */
  switchedOff?: (userId: string) => boolean | Promise<boolean>;
};

/** What the page asks with, and what it is told. */
export type Asked = { ok: true; app: string; account: string; token: string } | { ok: true; app: string; account: null; password: boolean; ways: { id: string; name: string }[] } | { ok: false; why: string };

export function desktopSignIn({ app, path = "/desktop-sign-in", switchedOff = () => false }: DesktopSignIn) {
  // One answer for every fault of a trade, so nobody learns which part was right.
  const calls = [
    [`${path}/ask`, `${app} does not sign people in at this address. Tell whoever runs it.`],
    [`${path}/answer`, SAYS.tooOld],
    [`${path}/trade`, SAYS.ranOut],
  ] as const;
  // The body is read here and not by better-auth, which has words of its own for one that is not JSON.
  const post = { method: "POST", disableBody: true } as const;
  const sent = async (request: Request | undefined, base: string): Promise<Record<string, unknown>> => {
    const body: unknown = fromOwnPage(request, base) ? await request.json().catch(() => null) : null;
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  };

  return {
    id: "desktop-sign-in",

    // better-auth would refuse a page of another site before the calls below see it, in words of its own.
    async onRequest(request, ctx) {
      const at = new URL(request.url).pathname;
      const why = calls.find(([call]) => at === new URL(ctx.baseURL).pathname.replace(/\/$/, "") + call)?.[1];
      if (!why || request.method !== "POST" || fromOwnPage(request, ctx.baseURL)) return;
      return { response: Response.json({ ok: false, why }, { status: 400, headers: { "cache-control": "no-store" } }) };
    },

    endpoints: {
      /** The page opened. It is told who is signed in in this browser, or how a person can be. */
      askDesktopSignIn: createAuthEndpoint(calls[0][0], post, async (ctx): Promise<Asked> => {
        ctx.setHeader("cache-control", "no-store");
        const no = (why: string) => (ctx.setStatus(400), { ok: false as const, why });
        const { internalAdapter, baseURL, options, socialProviders } = ctx.context;
        const { search } = await sent(ctx.request, baseURL);
        const t = readTry(String(search));
        if (!t) return no(SAYS.notWhole);

        const user = (await getSessionFromCtx(ctx, { disableCookieCache: true }))?.user;
        if (!user) return { ok: true, app, account: null, password: options.emailAndPassword?.enabled === true, ways: socialProviders.map(({ id, name }) => ({ id, name })) };
        if (await switchedOff(user.id)) return no(SAYS.switchedOff);

        const token = makeToken();
        await internalAdapter.createVerificationValue({ identifier: ASK + (await sha(token)), value: JSON.stringify({ user: user.id, ...t }), expiresAt: new Date(Date.now() + ASK_MS) });
        return { ok: true, app, account: user.email || user.name, token };
      }),

      /** The person pressed Yes or No. A code is made here and nowhere else. */
      answerDesktopSignIn: createAuthEndpoint(calls[1][0], post, async (ctx) => {
        ctx.setHeader("cache-control", "no-store");
        const no = (why: string) => (ctx.setStatus(400), { ok: false as const, why });
        const { internalAdapter, baseURL } = ctx.context;
        const { token, say } = await sent(ctx.request, baseURL);
        if (!isToken(token) || (say !== "yes" && say !== "no")) return no(SAYS.tooOld);

        // Read and deleted in one step, so a page works once.
        const row = await internalAdapter.consumeVerificationValue(ASK + (await sha(token)));
        if (!row) return no(SAYS.tooOld);
        const ask = JSON.parse(row.value) as Try & { user: string };

        // By the database, and not by the copy a cookie may hold for some minutes: a sign-in that was ended elsewhere, or that is
        // another person's by now, gives no code.
        const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
        if (session?.user.id !== ask.user) return no(SAYS.tooOld);
        if (await switchedOff(ask.user)) return no(SAYS.switchedOff);
        if (say === "no") return { ok: true as const, to: wayBack(ask, new URL(baseURL).origin, { error: "no" }) };

        const code = makeToken();
        await internalAdapter.createVerificationValue({ identifier: CODE + (await sha(code)), value: JSON.stringify({ user: ask.user, challenge: ask.challenge }), expiresAt: new Date(Date.now() + CODE_MS) });
        return { ok: true as const, to: wayBack(ask, new URL(baseURL).origin, { code }) };
      }),

      /** The page in the window trades the code for a sign-in of its own. */
      tradeDesktopSignIn: createAuthEndpoint(calls[2][0], post, async (ctx) => {
        ctx.setHeader("cache-control", "no-store");
        const no = () => (ctx.setStatus(400), { ok: false as const, why: SAYS.ranOut });
        const { internalAdapter, baseURL, logger } = ctx.context;
        const { code, secret } = await sent(ctx.request, baseURL);
        if (!isToken(code)) return no();

        // Read and deleted in one step. The code is gone once it was shown, right or wrong, so a secret can be tried once.
        const row = await internalAdapter.consumeVerificationValue(CODE + (await sha(code)));
        if (!row) return no();
        const kept = JSON.parse(row.value) as { user: string; challenge: string };
        // Step 2.46: a compare that takes as long for a wrong one as for the right one, so its time says nothing.
        if (!isToken(secret) || !constantTimeEqual(await sha(secret), kept.challenge)) return no();

        const user = await internalAdapter.findUserById(kept.user);
        if (!user || (await switchedOff(kept.user))) return no();
        // A new sign-in, not the browser's copied, so signing out in one leaves the other alone. A list of where a person is signed in
        // shows this name. The app's own rules may refuse to make one, as the admin plugin does for a banned account.
        const session = await internalAdapter.createSession(kept.user, false, { userAgent: "WX on this computer" }).catch((e: unknown) => void logger.error("desktop-sign-in: no sign-in was made.", e));
        if (!session) return no();
        await setSessionCookie(ctx, { session, user });
        return { ok: true as const };
      }),
    },
  } satisfies BetterAuthPlugin;
}
