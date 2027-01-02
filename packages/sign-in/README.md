# All three ways to sign in, in the window

In the WX desktop window, a password works with no work of yours. GitHub and Google do not, by themselves: a tab stays on your app's own address, and the person is signed in to those in their own browser. This package brings them back signed in. Your app needs [better-auth](https://better-auth.com), 1.6.16 or newer. It adds no table and no key.

## What works by itself, and what needs this

| In the window | Your work |
| --- | --- |
| A password | None |
| A yes for another service, like a calendar, also through Vercel Connect's `startAuthorization` | None. It opens in the person's browser, and your server learns of it as it does today. Your page shows it by [reading again](#a-yes-for-another-service-read-again). Your page at the end of it may open where nobody is signed in to your app, so let it say only that they can close the tab |
| Signing in with GitHub, Google or another maker, also through Vercel Connect's piece for better-auth | The three steps here |
| The same, in an app that is not on better-auth | Your server builds it, as part 3 of [the note of release 0.11.0](https://github.com/nkaustin83/wxbase/blob/main/releases/0.11.0.md) says, with the one field more that [the note of 0.14.0](https://github.com/nkaustin83/wxbase/blob/main/releases/0.14.0.md) adds |

## First, name two packages

Add them to your `package.json` beside the four you have, and install:

| | pnpm | npm |
| --- | --- | --- |
| `@wxbase/sign-in` | `workspace:*` | `file:wxbase/packages/sign-in` |
| `@wxbase/seam` | `workspace:*` | `file:wxbase/packages/seam` |

## 1. Your server: one line

```ts
import { desktopSignIn } from "@wxbase/sign-in";

export const auth = betterAuth({
  // what you have
  plugins: [/* what you have, */ desktopSignIn({ app: "Orders" })],
});
```

`app` is your app's name, as a person knows it. Two more may be left out: `path`, and `switchedOff: (userId) => …`, for an app that switches accounts off in a way of its own. An account that better-auth's admin plugin has banned is refused already.

**Where it goes in the list:** after your own plugins, and before `nextCookies()` when you have it. better-auth wants that one last.

**Does a plugin or a hook of yours do something each time a person signs in?** Look at how it knows. If it goes by the address, like a `matcher` for `/sign-in`, it does not see a sign-in from the window. Add the address, under better-auth's own:

```ts
matcher: (ctx) => (ctx.path?.startsWith("/sign-in") ?? false) || ctx.path === "/desktop-sign-in/trade",
```

better-auth's `databaseHooks.session.create.after` sees every way in, with no address to name. Do not open the matcher to every address and go by `newSession`: that is there also when a person only saves their name.

## 2. The page that asks

Give it the address `/desktop-sign-in`. In Next.js this is the whole of `app/desktop-sign-in/page.tsx`:

```tsx
"use client";
import { DesktopSignInPage } from "@wxbase/sign-in/page";
import { tokensCss } from "@wxbase/tokens";

export default function Page() {
  return (
    <>
      <style>{tokensCss()}</style>
      <DesktopSignInPage />
    </>
  );
}
```

Leave the `<style>` out where your layout has it. The page must open for a person who is not signed in, so keep it out of what your own sign-in guards. It needs `@wxbase/shell/all.css`. Do you import the base's sheets one by one? Then add `@source` for `wxbase/packages/sign-in/src`, or the page loses its width.

better-auth at an address other than `/api/auth`? Give the page `auth="/your/address"`. `path` is where the server's three calls are under that address, and not where the page is. One of your own goes to both, `desktopSignIn({ path: "/your-path" })` and `<DesktopSignInPage path="/your-path" />`. **Change either, and `trade` in step 3 changes with it:** it is that address, then the path, then `/trade`.

## 3. Your buttons

```ts
import { hostHere, signInWithBrowser } from "@wxbase/seam";

async function withGitHub() {
  if (!hostHere()) {
    await authClient.signIn.social({ provider: "github" }); // a browser: as you do now
    return;
  }
  const r = await signInWithBrowser("/desktop-sign-in?with=github", { trade: "/api/auth/desktop-sign-in/trade", opened: () => say("Finish in your browser.") });
  if (r?.ok) location.reload();
  else if (r) say(r.why);
}
```

`with` is the maker's id in better-auth: `github`, `google`, or the `providerId` you gave `genericOAuth`. Call it from the press itself. The page and better-auth must be at one address, since a tab's sign-in belongs to that address.

## A yes for another service: read again

A person with two screens may have WX on one and their browser on the other. They say yes in the browser and look at your tab, but never go back to it, so it gets no `focus`. So read again on `focus`, and every few seconds from the press until the yes is there. Stop after ten minutes, since a person may say no.

```tsx
const [asked, setAsked] = useState(0); // when the person pressed
const waits = asked > 0 && !connected;
useEffect(() => {
  const again = () => void readConnected();
  window.addEventListener("focus", again);
  const every = waits ? setInterval(() => (Date.now() - asked > 600_000 ? setAsked(0) : again()), 3000) : undefined;
  return () => (window.removeEventListener("focus", again), clearInterval(every));
}, [waits, asked]);
```

Call `setAsked(Date.now())` in the press, before your page goes to the service's address. That page opens in the browser, and your tab stays where it is.

## What a person does

One press in WX, and one Yes in their browser. WX then comes to the front with the tab signed in, and the browser says they can close its tab. When they are not signed in to your app there, the page takes them to GitHub or Google first, by itself. Signing out in one leaves the other alone.

## See that it works

This needs the WX window, which is not public yet.

1. Press each button in the window, in a real Chrome and a real Firefox. The number in WX is the number on the page.
2. Press No once. WX says so, and nobody is signed in.
3. Open the address from the browser's history. It asks again, and gives nothing by itself.

**If the page says that your app does not sign people in at this address,** the address in the browser is not the `baseURL` you gave better-auth. The page's own calls must come from that one.

**If the window says "That page was another app's",** the address your app has in WX is not its `baseURL`. Since 0.14.0 a yes names the app it is for, by its `baseURL`, and the window gives a code to no other. `https://orders.example` and `https://www.orders.example` are two, and so are `localhost` and `127.0.0.1`.

**If you have a content policy,** `connect-src 'self'` is enough. The page sends no form. Never show it in a frame: it asks nothing there.

**Do you keep better-auth's values in a second store, like Redis, and not in your database?** That store needs `getAndDelete`, or two uses of one code at the same moment could both work. better-auth 1.7 will not take a store without it. 1.6 takes it, and writes a warning in your log.

Tried on better-auth 1.6.16, 1.6.35, 1.7.30, 1.7.32 and 1.8.0-beta.13.
