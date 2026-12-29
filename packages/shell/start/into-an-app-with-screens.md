# Take the base into an app that already has screens

For a Next.js app that has pages, styles and a sign-in of its own, and wants WX pages beside them. Your old pages stay as they are: the same addresses, the same look, dot for dot. For a new app, use [the start guide](README.md) instead.

It needs release 0.12.0 or later. It was tried on Next 16.5.3, React 19.3.1, Tailwind 4.3.5 with `@tailwindcss/postcss`, better-auth 1.7.32 and npm.

**The one choice that matters.** Give the old pages and the WX pages a root layout each. Do not nest WX under the layout you have, and do not add the base's two lines to the sheet you have:

| Way | Old pages | WX pages |
| --- | --- | --- |
| The base's lines in your one sheet | All of them break. The base's theme replaces yours | Break too |
| One root layout, WX nested in it | Right at first. After a visit to WX with no whole load they lose their focus rings, paddings and text sizes | Wear your font, line height and scrollbars |
| **A root layout each** | **The same, dot for dot** | **The same as in a new app** |

The price is a whole page load between an old page and a WX page. Between two old pages nothing changes.

## Before you start

Take a picture of every old page, by day and by night, wide and narrow, and with the Tab key on its first control. You need them in step 6.

These steps write `src/`. If your `app` folder stands at the top of your app, leave `src/` out of every path.

## To the first WX page

### 1. Give the old pages a root layout of their own

Make the folder `src/app/(old)` and move everything that is a page or belongs to one into it, with `git mv`: `layout.tsx`, `globals.css`, `not-found.tsx`, `error.tsx`, `loading.tsx`, `page.tsx`, and every folder of pages, your own `(groups)` too. A name in round brackets is never part of an address, so no address changes.

**These stay in `src/app`:** `api`, `icon`, `favicon.ico`, `manifest`, `robots`, `sitemap`, and `global-error.tsx`.

Then look for words that name the old folders: an import of `@/app/(dashboard)/…`, a test, a `revalidatePath("/(dashboard)/…")`. Each one gets `(old)` in it.

### 2. Pull the copy, and keep it out of your own tools

Save [`tools/base/pull.mjs`](https://github.com/nkaustin83/wxbase/blob/main/tools/base/pull.mjs) from the public copy as `tools/pull.mjs` in your app, and commit it. Then:

```sh
node tools/pull.mjs --into . --from https://github.com/nkaustin83/wxbase.git --at HEAD
```

It writes the folder `wxbase`. Its files are read only. Never edit them. Commit the whole folder, or only `wxbase/wxbase.lock.json`. With only the lock, pull again before each install.

**Add the lines it prints at the end.** Your old Tailwind sheet, your type check, your lint and your formatter read every file in your app, and the copy is now one of them. The pull looks for each of the four, and prints a line for each one that would read the copy. An app may need fewer than four. Left out, your old pages download twice the CSS, and the formatter rewrites the copy. It prints a line at each pull until it is there. It knows ESLint and Prettier. With another tool, do the same by its own rule: in Biome it is `"!wxbase"` in `files.includes`.

Your type check's `lib` has to be `esnext`, or `ES2023` or later. Leave `noPropertyAccessFromIndexSignature` off, as it is in a new Next.js app. With it on, ten places in the copy are errors.

### 3. Name the packages and install

In `package.json`, under `dependencies`, for npm. For pnpm the word is `workspace:*`, and the pull says what else it needs.

```json
"@wxbase/contracts": "file:wxbase/packages/contracts",
"@wxbase/shell": "file:wxbase/packages/shell",
"@wxbase/tokens": "file:wxbase/packages/tokens",
"@wxbase/ui": "file:wxbase/packages/ui"
```

Install, then `node wxbase/check.mjs`. It should say that the copy matches its lock. Add it to your app's own checks, so an edit to the copy never goes unseen. An app with zod 4.0.17 or later keeps its own under npm, and gets no second one.

### 4. Copy the files

```sh
cp -r wxbase/packages/shell/start/next/. src/
cp wxbase/packages/shell/start/engine.ts src/wx/
mkdir -p public && cp wxbase/packages/tokens/first-look.js public/
chmod -R u+w src/wx "src/app/(wx)" src/app/global-not-found.tsx public/first-look.js
```

The last line makes yours writable, since the copy's files are not. On Windows, run these in Git Bash. Or copy the files by hand, and take read only off with `attrib -r`. You now have:

| File | What it is |
| --- | --- |
| `src/wx/app.ts` | What you fill in: your app's name, and the light or dark of your old pages |
| `src/wx/engine.ts` | What answers the page. It holds three made-up jobs, until you put your own there |
| `src/wx/workspace.tsx` | The page's places, who is signed in, and the link back to your old pages |
| `src/wx/show.tsx` | It draws the workspace in a browser only |
| `src/wx/wx.css` | The WX pages' own sheet |
| `src/app/(wx)/layout.tsx` | Their own root layout |
| `src/app/(wx)/error.tsx` | What a WX page that breaks shows |
| `src/app/(wx)/wx/page.tsx` | The first WX page, at `/wx` |
| `src/app/global-not-found.tsx` | A missing address still shows your old page. With two root layouts, Next can't tell whose it is |
| `public/first-look.js` | It puts the kept look on the page before anything is drawn |

`src/app/global-not-found.tsx` needs a word in `next.config.ts`:

```ts
experimental: { globalNotFound: true },
```

### 5. Fill in what is yours

- **`src/wx/app.ts`:** the `id`, the `name`, the `scope` under it, and a `mark` of one letter. Give `APP` in `src/wx/engine.ts` the same word as `id`.
- **`src/app/(wx)/wx/page.tsx`:** ask for the person the way your old pages do. It needs their `id` and their `name`. With one `id` for all, two people at one computer share what they mark.
- **`src/app/global-not-found.tsx`:** take out of its `export` line what your old layout does not have.
- **Does your app send people who are not signed in to a login page?** Then its guard, `proxy.ts` or `middleware.ts`, sends `/first-look.js` there too. Add it to what your guard lets through. Without that, a WX page that opens for somebody signed out comes up in the wrong look.

**Your old Tailwind sheet reads the WX pages' own files too.** It is little at first, and it grows with them. Two more lines beside the one from step 2 end it. From `src/app/(old)/globals.css` they are:

```css
@source not "../(wx)";
@source not "../../wx";
```

If a WX page needs a provider from your old layout, add that one to the WX layout. Put nothing else of the old layout there: no font, no class, no sheet.

### 6. Look

Build, and open `/wx`. **You should see** a rail with Needs you and Jobs, and three cards. The first says "Finish it by Friday."

Now compare every old page with its picture: opened by its address, and again after a visit to WX. They match dot for dot.

## Then, what most apps want

### 7. A way there and back

From an old page, link to `/wx`. It is a whole page load, so there is nothing to fetch ahead:

```tsx
<Link href="/wx" prefetch={false}>Workspace</Link>
```

That link changes the old pages it stands on, so do it after you have compared them. **It is needed in the desktop window,** which shows no Back button. It lands on the first place, and WX offers the place they were on.

From WX, a row may open an old page. Rows are in what `resolve` answers, in `src/wx/engine.ts`: a list's are what it lists, and a record's stand under its words.

```ts
sections: [{ label: "Boats", rows: [{ label: "The Pelican", value: "Berth 12", opens: { page: "/boats/12" } }] }],
```

It opens in the same tab. Back brings the float, the scroll, the chat and the words not sent back as they were.

**An answer still being written** when the tab leaves WX goes one of two ways:

- It goes on, and is there when the person comes back, when your agent runs on your server, your server holds the turn, and your port gives `pickUp`.
- In any other app it is cut off. The words that came stay, with Ask again.

The link back, "The old pages", is in `src/wx/workspace.tsx`, under `foot`. Call it what your people call them. It stands at the foot of the rail. On a phone the rail is closed until a person opens it. The browser's Back works both ways.

**WX does not show who is signed in, and has no way to sign out.** Your old pages have both. To have them in WX too, draw them under `foot`, beside that link.

### 8. One light or dark

Your old pages keep light or dark in one place, and WX keeps its own in another. So a person who works at night opens WX for the first time in full light. One line in `src/wx/app.ts` joins them:

```ts
export const ownMode: OwnMode | undefined = { key: "your.theme", light: "day", dark: "night", system: null };
```

| It says | What to put there |
|---|---|
| `key` | The name your old pages keep it under in the browser's own storage, `localStorage` |
| `light`, `dark` | Their words for the two, exactly as they are kept |
| `system` | Their word for a person who goes by the computer. `null` when they keep nothing for that person. With a word here, a person who has picked nothing starts at `mode` in `defaults`, so give `firstLookTag` in the WX layout the same `mode` |

The WX layout and the workspace both read it from there. Leave out `settings` on `AppMount`: the page would then keep the mode itself, and this is not read.

**What it does.** Your old key is the one truth. WX reads it before the first paint, and a pick in Settings writes it. With `system: null`, picking System takes the key away. A word WX does not know goes by the computer, and WX leaves it alone until the person picks another. A change on an old page in another tab shows in WX at once. Light or dark then stays on that computer. It is not sent to your server with the person's other settings.

**What it does not do:**

- An old page that is already open does not hear a change made in WX. It shows it at its next load.
- Does your server always draw the old pages in light, and the browser turn them dark after? Then a person in the dark sees light for a moment on an old page, as before WX. It is the old side's own.
- It can't read a cookie, or a setting kept on your server.

**On the day the old pages go,** put `undefined` there. WX has kept the last pick, so nobody's light or dark changes.

### 9. A content policy

If yours allows inline styles and scripts, with `'unsafe-inline'`, there is nothing to do. If it is strict, with a nonce for each page, give that nonce to every tag in the WX layout's head: the `<style>` and each `<script>`. Read it from the request, as your old layout does:

```tsx
const nonce = (await headers()).get("x-nonce") ?? undefined;
```

The layout is then `async`, and each of those tags gets `nonce={nonce}` and `suppressHydrationWarning`. Reading the request also makes every WX page draw on the server for each visit. It must: a page built ahead has no nonce, and nothing on it runs.

### 10. Signing in, in the desktop window

Only if people sign in with GitHub, Google or another maker. A password works with no work. The whole of it is in [All three ways to sign in](../../sign-in/README.md): two more packages to name, one line on your server, a page, and your buttons. It says where the line goes, and what a hook of yours has to know. Beside pages you already have, two things are different:

- The page goes in `src/app/(wx)/desktop-sign-in/page.tsx`, with no `<style>`, since the layout has it.
- Your guard must let `/desktop-sign-in` through for a person who is not signed in.

## At the end

1. Compare every old page with its picture, opened by its address, and again after a visit to WX. The link of step 7 is the only thing that may differ.
2. Type a wrong address, signed in. It is your old missing page, with the code 404. Signed out, it does what it did before.
3. Sign out on an old page. `/wx` must ask you to sign in.
4. Set WX to dark, and reload it. No flash of light.
5. `node wxbase/check.mjs`, your types, your lint, your formatter, your build.
