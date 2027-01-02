# Start here

**No app yet?** One line makes a whole one, with accounts:

```
npx -y github:nkaustin83/wxbase my-app
```

The steps here are for doing it by hand, or for an app you have already.

**Does your app have pages already?** Then follow [its own guide](into-an-app-with-screens.md). The steps here are for a new app, and step 3 would break every page you have.

This folder is the smallest app on the base. It draws the whole workspace, with three made-up jobs. Get it on your screen first, then swap its answers for your own.

It has two files to copy: `engine.ts`, which answers the page, and `workspace.tsx`, which draws it. The folder `next` is for an app that has pages already. The base's own checks build and draw them at every release.

Do these after the pull and its link, which the base's own README has.

## 1. Name the packages

Your app names four: `@wxbase/contracts`, `@wxbase/shell`, `@wxbase/tokens` and `@wxbase/ui`. They bring the others.

It also needs `react` and `react-dom` from 19.2 on, and Tailwind 4: `tailwindcss` with `@tailwindcss/vite`, or `@tailwindcss/postcss` for Next.js. Tailwind 3 does not work.

**An empty app to do this in,** with no accounts: `npm create vite@latest my-app -- --template react-ts`. Take out the CSS it comes with, and add `tailwindcss()` to the plugins in its `vite.config.ts`.

## 2. Leave the copy out of your own tools

Your type check, your lint and your formatter read every file in your app, and the copy is now one of them. From release 0.12.0 the pull prints a line for each one that would read it. When your `tsconfig.json` takes in the whole folder, as a new Next.js app's does, it is `wxbase` in `exclude`:

```json
"exclude": ["node_modules", "wxbase"]
```

What you import from it is still checked. Without this, the type check asks for `@playwright/test`, which only the base's test kit uses. Your `lib` has to be `esnext`, or `ES2023` or later.

## 3. Your CSS

In a new app these two lines are the whole of it. Your own rules come after them. **Not in the sheet of pages you already have:** the base's theme replaces every other one in the same sheet.

```css
@import "tailwindcss";
@import "@wxbase/shell/all.css";
```

`all.css` brings the fonts and every sheet in its order, and tells Tailwind where the parts are.

## 4. The page

Copy `engine.ts` and `workspace.tsx` into your app, and draw `Workspace`. The pull makes its files read only, and a copy may stay so. Make yours writable first: `chmod u+w engine.ts workspace.tsx`, or `attrib -r` on each in Windows.

`Workspace` puts `tokensCss()` on the page in a `<style>`. **Keep that line.** Without it the page draws with no look, and nothing fails.

It draws in a browser only, since it reads the address and what the device keeps. In Next.js, load it with server drawing off:

```tsx
"use client";
import dynamic from "next/dynamic";

const Workspace = dynamic(() => import("./workspace").then((m) => m.Workspace), { ssr: false });

export default function Page() {
  return <Workspace />;
}
```

Your page's head needs this viewport tag. In Next.js, give the same four parts to the `viewport` export.

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
```

**You should see** a rail with Needs you and Jobs, three cards, the first saying "Finish it by Friday.", and the line "3 open jobs." Press Finish it on a card, and the card says "Done by you." with Undo beside it. Undo brings the card back. Open Work, at the right, and it is there too.

## 5. The look a person kept, from the first moment

Without this, a page kept in dark draws light first and turns dark when its code has run. The base gives a small script that puts the kept look on the page before anything is drawn. It goes in the head, before your styles, and `data-app` is the `id` you give `AppMount`.

Copy `wxbase/packages/tokens/first-look.js` to where your app serves files from, like `public`, and name it in the head. It is read only too, so make your copy writable, or a newer one can't be put over it:

```html
<script src="/first-look.js" data-app="start"></script>
```

`data-look`, `data-mode` and `data-spacing` on the tag say where a new person starts. Give them when you give `defaults`, with the same words.

In Next.js, do it in `app/layout.tsx`. Put the colors in the head too, so they are there before the code is, and tell React that the script changes the first tag:

```tsx
<html lang="en" suppressHydrationWarning>
  <head>
    <style dangerouslySetInnerHTML={{ __html: tokensCss() }} />
    <script src="/first-look.js" data-app="start" />
  </head>
  <body>{children}</body>
</html>
```

**Do pages from before WX keep light or dark in the browser's storage?** From release 0.12.0 one line makes both sides one: their key, and their words for light, dark and the system. Give it to the tag and to `AppMount`:

```tsx
import { firstLookTag, type OwnMode } from "@wxbase/tokens";

const ownMode: OwnMode = { key: "your.theme", light: "day", dark: "night", system: null };

<script src="/first-look.js" {...firstLookTag({ app: "start", ownMode })} />
<AppMount ownMode={ownMode} /* and the rest */ />
```

`system` is `null` when those pages keep nothing for a person who goes by the computer. Copy `first-look.js` again if yours is older than 0.12.0.

**If your app has a content policy,** the file works under `script-src 'self'`. To write the script into the page and save a request, use the words `firstLook` from `@wxbase/tokens`, and put `firstLookHash` in the policy. A policy that takes neither refuses the script. The page then works as before, light first.

**If the policy is strict, with a nonce for each page,** it refuses the colors too, and WX comes up with none. So:

- Give the page's nonce to every tag here: the `<style>` and the `<script>`. In Next.js each of them also gets `suppressHydrationWarning`.
- Draw every WX page on your server for each visit. In Next.js, reading the nonce with `headers()` does that. A page built ahead has no nonce, and nothing on it runs.

**If your app sends people who are not signed in to a login page,** its guard sends `/first-look.js` there too. Add it to what your guard lets through.

## 6. The React compiler

It is not required. The base is written for it, so turn it on if you can. In Next.js, set `reactCompiler: true` and install `babel-plugin-react-compiler`. For Vite, the copy's README has the versions.

## Swap in your own

`Seam`, in `packages/seam/src/seam.ts`, says what each call is for. `AppMountProps`, in `packages/shell/src/app-mount.tsx`, says what the page takes. Four are required: `app`, `me`, `seam` and `places`.

**Who is asking.** Every call gives `asking` first. That is what the page says, and it is never proof. Your server decides who it is by its own session.

**What the page does with your words:**

| You give | How it is read |
| --- | --- |
| An action's `verb` | It is the button. Name what it does in your app. Each card has a Done button of the page's own too, which is only the person's own mark, so "Mark it done" would read as the same thing. |
| A card's `title` | Leave the last full stop off. The page adds it. |
| A figure's `label` | It is read after its number: "3 open jobs". So write "Open jobs", not "Every job". |
| A plain fact with nothing to open | Put it in the record's `says`, in words under the title. A row is only for what opens something. |
| What a row, a card or a figure `opens` | `resolve` has to answer it, lists too. Throw `Gone` for what is not there. Any other error says it could not be read, with Try again. |
| A picture in a report | Its address comes from your server. Never pass on an address an agent wrote: the page would ask that host for it, and tell it that a person is reading. Hold the picture back in your own words, or fetch it yourself first. |
| A place's `list` | A short one is resolved like a record, and the rows of its first section are the Collection. For a long one, give the seam `rows`. |
| `rows`, a page of a long list | Your server filters, sorts, groups and counts. Send what you used in `used`, not what was asked. Leave out what you can't do, and the page says it was not used. Give `next` as the place of the last row in your order, so a row that comes or goes moves nothing. |
| `many` on a page of rows | Each row gets a box to tick. The press comes to `act` with every ticked thing and `how: "bulk"`. |
| `asks`, for a press on many things | Name a few in its words, and how many more. Put your app's name or a rule's on the draft, never the person's own. Nobody reviews their own draft, so with their name on it they could never say yes. |
| `changed` | Say `{ list }` when a list has changed. The page reads it again and moves no row under the person. |
| A row that leads out | `opens: { address }`, https only. Any other address fails the whole page of rows. |
| A row that opens one of your app's own pages from before WX | `opens: { page: "/boats/12" }`. It begins with one slash and stays on your app's own address. Any other fails the whole page of rows. It opens in the same tab and can't be ticked. Give that page a link back to WX. |
| What an act, a run or a history line `says` | A whole sentence, with its full stop. The page puts "Done by you." before an act's. |
| Undo | It stands on the line of a card that was done here, and in the Work pane beside its history line. The line needs its `run`, its `act` and a `takeBack` of undo. Once it is undone, answer that line with a `takeBack` of none. |
| `refused` from an act | The page says why. The card stays, with no tick. |
| A throw from `act`, `decide`, `undo` or `resume` | The page says the app did not answer. To say no in your own words, give `refused`. |
| `notRead` on the feed | What you could not read this time, by how its cards' ids begin. Fill it. A card left out of a feed with no `notRead` is taken for finished, and what a person marked on it goes. |

**Signing in, in the desktop window.** From release 0.11.0:

- A password works, with no work of yours.
- So does a yes for another service, like a calendar. It opens in the person's own browser. Read again on `focus`, and every few seconds while you wait for it: [how, and why](../../sign-in/README.md#a-yes-for-another-service-read-again).
- GitHub, Google and any other maker of sign-ins need three steps: [All three ways to sign in, in the window](../../sign-in/README.md).
- Those steps are for an app on better-auth. Any other app builds its server's half as part 3 of [the note of release 0.11.0](https://github.com/nkaustin83/wxbase/blob/main/releases/0.11.0.md) says, and sends one field more, `from`, as part 1 of [the note of release 0.14.0](https://github.com/nkaustin83/wxbase/blob/main/releases/0.14.0.md) says. Without that field the window refuses the sign-in.

**With no agent.** Leave out `plug` and `agent`. There is no chat then. Everything that asks stays, and each says "No agent to ask yet" when pressed. `noAgent` is what stands under the ask box. When you have an agent, give its port as `plug` and its name as `agent`.

**Work that moves through steps.** From release 0.13.0. A Flow shows where each thing stands, by step or by time, now or at any moment before. It takes a place and one call:

```ts
// In places:
{ id: "yard", name: "The yard", layout: "flow", flow: { app: "start", type: "flow", id: "yard" }, empty: "Nothing is in the yard." }

// In your engine:
async flow(_asking, ask) {
  return {
    steps: [{ id: "new", name: "New" }, { id: "packing", name: "Packing" }, { id: "sent", name: "Sent" }],
    items: [
      {
        id: "o-12",
        label: "Rope for the Heron",
        opens: { app: "start", type: "job", id: "gate", label: "Mend the gate" },
        stays: [
          { from: "2026-12-28T15:00:00Z", step: "new" },
          { from: "2026-12-29T09:30:00Z", step: "packing", stage: "needs-you" },
        ],
      },
    ],
    from: ask.from ?? "2026-12-22T00:00:00Z",
    at: new Date().toISOString(),
  };
}
```

- A stay is where a thing was, and since when. The oldest comes first, and the last is where it stands now. Send every stay since `from`, and the one in force at `from` though it began before. `staysSince` from `@wxbase/contracts` cuts a longer past that way.
- Where something was that you did not keep, say so: `{ from, notKept: "The old book was lost." }`. The page never guesses.
- Two to nine steps, and 500 things at most. With more, give `more`: how many there are, and the list that holds them.
- `stage` marks what needs a person: `needs-you`, `stuck` or `failed`. When that changes and the step does not, it is a new stay in the same step.
- `line`, a second line for an item, says what the thing is, not where it stands. An item has one for all time, so a line about today would be wrong when a person goes back.
- When something moves, tell the page through `changed`, with the pointer its place has: `tell({ flow: { app: "start", type: "flow", id: "yard" } })`. It reads that Flow again.

**Some parts come later than the rest:** what draws a Flow, Find anything's box, the list of keys, a person's own settings, and one thing at a time. You do nothing for it. Your bundler makes files of their own from them, under names it picks, and Vite and Next.js both do. The page asks for them once it is up and at rest, in every app, or when a person goes to one before that. Two things to know:

- Serve those files as you serve your other scripts. A guard that sends people who are not signed in to a login page has to let them through, as it does the rest of your build.
- After you put a new version up, a tab that was open before asks for the old file. If it is gone, the page says so where that part would be, with Try again, and then with a press that reloads the page. Many hosts keep the last version's files for a while, and then nobody sees that. If you put a build folder up yourself, add the new files first, and take the old ones away later.

**A record that opens in layers, and words said two ways.** From release 0.13.0. Give what `resolve` answers `layers`, up to six, and a person opens one at a time:

```ts
layers: [
  { id: "said", name: "What was said", sections: [{ rows: [], text: "Sam said the hinge is bent.", detail: "Sam said the lower hinge is bent by 4 mm, and that a new one takes two days." }] },
  { id: "photos", name: "The photos", later: true },
  { id: "first", name: "The first price", notKept: "It was said on the phone, and nobody wrote it down." },
],
```

A long one can be `later: true`, and your `layer` call answers it when it is opened. One you did not keep says `notKept`, with why. Anywhere you give `detail` beside what is said short, a person picks Basic or Detail, and `basicAndDetail` on `app` puts the same choice in Settings.

**One read for a whole page.** From release 0.13.0, and only if you want it. With `open` on your engine, the page asks for all it needs at once and not in several calls. The ask names each part. Bring all of them or some, and what you leave out is asked for on its own.

**The two looks.** The base ships `vanilla` and `seshm-classic`, each light and dark. A person picks in Settings, in the rail, and the device keeps it. `defaults` sets where a new person starts, like `defaults={{ look: "seshm-classic" }}`.

**Where a person left off.** A reload brings back the place, the open pane, the run they followed, the chat and the cursor. A new tab opens clean and offers the last place. You do nothing for it, but three things help:

- Keep a run's `id` the same after a reload. One that `run` no longer answers is let go.
- If your agent still holds a draft that waits for a yes, answer it from `resume`. The page shows it again.
- Give a run a `line`, for what it works on, and `heard`, for when you last heard from it. The page says how long ago that is.

**What a person keeps.** Done, Later, pins, notes, settings and where they were last stay on their device. To have them follow the person, give `kept`. Before you do, see that your feed fills `notRead`. Without it, one feed that could not be read takes a person's marks away on every device.
