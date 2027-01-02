# wxbase

Make a whole app, with accounts, in one line:

```
npx -y github:nkaustin83/wxbase my-app
```

It makes the folder `my-app`, gets what it needs, which takes a minute or two, and opens your browser. You make an account there, and you are in. The account and all you make stay in a file on your computer. npm may ask first if it may go on: press Enter.

It needs [Node](https://nodejs.org) 22.16 or newer, and [git](https://git-scm.com). The app is yours to change: Next.js, accounts by better-auth, and this base as a read-only copy. GitHub and Google show on its sign-in page once you add their keys. Its own README says where things are, and what has to change before it goes on the web.

wxbase is the WX base: one workspace UI, as eight TypeScript packages, that an app is built on.

Lines is the first app built on it: [www.p-lines.co](https://www.p-lines.co).

## How an app pulls it

The line above does all of this for a new app. For one you have already, or to do it by hand:

An app takes the base as a read-only copy. It keeps one script and one lock in git.

**Does your app have pages already?** Start with [its own guide](packages/shell/start/into-an-app-with-screens.md), not with the steps below. Your old pages stay as they are. It moves them first, and has these steps in its own order.

For a new app:

1. Copy `tools/base/pull.mjs` from this repo into your app, as `tools/pull.mjs`. It runs alone, with only Node and git.
2. Make your app's `package.json` and its lock file first, if it is new. With neither, the pull writes for pnpm, so an npm app adds `--manager npm`. Then pull the base:

   ```
   node tools/pull.mjs --into . --from https://github.com/nkaustin83/wxbase.git --at HEAD
   ```

   It writes `wxbase/` in your app: the packages, the check, a README, the license, and `wxbase.lock.json`. The lock holds this repo's commit and a hash of every file.
3. On the first pull, link the packages. The pull reads which package manager your app uses, and writes the copy for it. Add `--manager npm` or `--manager pnpm` if it reads it wrong.
   - pnpm: list `wxbase/packages/*` in your app's `pnpm-workspace.yaml`, and run `pnpm install`.
   - npm: in your app's `package.json`, name `contracts`, `shell`, `tokens` and `ui` by their folders, like `"@wxbase/shell": "file:wxbase/packages/shell"`, and run `npm install`. They bring the others.
4. Check the copy, and add the check to your app's checks:

   ```
   node wxbase/check.mjs
   ```

   It fails on a changed, added, or missing file. It needs only Node, so it can run before an install.
5. **Draw the page.** Follow [packages/shell/start](packages/shell/start/README.md), the smallest app that draws the whole workspace: two files to copy, two lines of CSS, and how the page reads what you give it. It is in your copy too.

Never edit the copy. What an app adds comes through a door, and each is a prop of `AppMount`: the engine's adapter (`seam`), its places and layouts (`places`), its own surfaces (`surfaces`), its dock plug (`plug`), its looks (`looks`), and what a person keeps (`kept`). A missing door is added to the base, as a release. Read `wxbase/README.md` after each pull. It says what an app has to know that is not a door.

To update, run the pull again with `--at HEAD`. It prints the upgrade note of every release between the one your lock holds and the new one, oldest first. Without `--at`, the pull fetches the commit your lock names. In git, keep the whole copy, or keep only `wxbase/wxbase.lock.json` and pull before each install, since your app names folders that are not there until then.

## Taking one part

The pull above is for an app built on the base. To take one part into an app of your own, this repo is also a registry for [shadcn's CLI](https://ui.shadcn.com/docs/registry/github). Name a commit, so you get the same files each time:

```
npx shadcn@latest add nkaustin83/wxbase/button#<commit>
```

Then add one line to your CSS, after Tailwind 4:

```
@import "tailwindcss";
@import "./components/ui/wx/wx.css";
```

The parts: button, card, count, float-frame, fold, icon, notice, pick-menu, point-menu, tag, tip.

What you take is your own copy. It isn't pinned after it lands, nothing updates it, and no check fails when you edit it. Three things to know:
- WX's theme replaces Tailwind's own, so a class like `bg-red-500` stops working, and another set's colors do too.
- It wears vanilla. For dark, put `data-look="vanilla" data-mode="dark"` on the page's `html`.
- To take a newer one over an older one, add `--overwrite`. Without it the CLI keeps the files you have.

## Releases

Each release has a 0.x number and an upgrade note for a build agent, in `releases/`. The second number moves for a change an app has to act on. The third moves for one it need not. Newest first:

- [0.14.0](releases/0.14.0.md), Jan 1, 2027
- [0.13.0](releases/0.13.0.md), Dec 29, 2026
- [0.12.0](releases/0.12.0.md), Dec 28, 2026
- [0.11.0](releases/0.11.0.md), Dec 28, 2026
- [0.10.0](releases/0.10.0.md), Dec 27, 2026
- [0.9.0](releases/0.9.0.md), Dec 24, 2026
- [0.8.2](releases/0.8.2.md), Dec 23, 2026
- [0.8.1](releases/0.8.1.md), Dec 23, 2026
- [0.8.0](releases/0.8.0.md), Dec 23, 2026
- [0.7.12](releases/0.7.12.md), Dec 22, 2026
- [0.7.11](releases/0.7.11.md), Dec 22, 2026
- [0.7.10](releases/0.7.10.md), Dec 22, 2026
- [0.7.9](releases/0.7.9.md), Dec 22, 2026
- [0.7.8](releases/0.7.8.md), Dec 21, 2026
- [0.7.7](releases/0.7.7.md), Dec 21, 2026
- [0.7.6](releases/0.7.6.md), Dec 21, 2026
- [0.7.5](releases/0.7.5.md), Dec 20, 2026
- [0.7.4](releases/0.7.4.md), Dec 20, 2026
- [0.7.3](releases/0.7.3.md), Dec 20, 2026
- [0.7.2](releases/0.7.2.md), Dec 19, 2026
- [0.7.1](releases/0.7.1.md), Dec 19, 2026
- [0.7.0](releases/0.7.0.md), Dec 19, 2026
- [0.6.15](releases/0.6.15.md), Dec 19, 2026
- [0.6.14](releases/0.6.14.md), Dec 19, 2026
- [0.6.13](releases/0.6.13.md), Dec 19, 2026
- [0.6.12](releases/0.6.12.md), Dec 19, 2026
- [0.6.11](releases/0.6.11.md), Dec 18, 2026
- [0.6.10](releases/0.6.10.md), Dec 17, 2026
- [0.6.9](releases/0.6.9.md), Dec 17, 2026
- [0.6.8](releases/0.6.8.md), Dec 17, 2026
- [0.6.7](releases/0.6.7.md), Dec 17, 2026
- [0.6.6](releases/0.6.6.md), Dec 11, 2026
- [0.6.5](releases/0.6.5.md), Dec 9, 2026
- [0.6.4](releases/0.6.4.md), Dec 9, 2026
- [0.6.3](releases/0.6.3.md), Dec 9, 2026
- [0.6.2](releases/0.6.2.md), Dec 9, 2026
- [0.6.1](releases/0.6.1.md), Dec 9, 2026
- [0.6.0](releases/0.6.0.md), Dec 9, 2026
- [0.5.0](releases/0.5.0.md), Dec 9, 2026
- [0.4.1](releases/0.4.1.md), Dec 8, 2026
- [0.4.0](releases/0.4.0.md), Dec 8, 2026
- [0.3.2](releases/0.3.2.md), Dec 8, 2026
- [0.3.1](releases/0.3.1.md), Dec 8, 2026
- [0.3.0](releases/0.3.0.md), Dec 8, 2026
- [0.2.3](releases/0.2.3.md), Dec 8, 2026
- [0.2.2](releases/0.2.2.md), Dec 8, 2026
- [0.2.1](releases/0.2.1.md), Dec 8, 2026
- [0.2.0](releases/0.2.0.md), Dec 8, 2026
- [0.1.0](releases/0.1.0.md), Dec 8, 2026

## License

MIT. Copyright (c) 2026 Built By APE. See [LICENSE](LICENSE).
