# wxbase

wxbase is the WX base: one workspace UI, as seven TypeScript packages, that an app is built on.

Lines is the first app built on it: [www.p-lines.co](https://www.p-lines.co).

## How an app pulls it

An app takes the base as a read-only copy. It keeps one script and one lock in git.

1. Copy `tools/base/pull.mjs` from this repo into your app, as `tools/pull.mjs`. It runs alone, with only Node and git.
2. Pull the base:

   ```
   node tools/pull.mjs --into . --from https://github.com/nkaustin83/wxbase.git --at HEAD
   ```

   It writes `wxbase/` in your app: the packages, the check, a README, the license, and `wxbase.lock.json`. The lock holds this repo's commit and a hash of every file.
3. On the first pull, list `wxbase/packages/*` in your app's `pnpm-workspace.yaml` and run `pnpm install`.
4. Check the copy, and add the check to your app's checks:

   ```
   node wxbase/check.mjs
   ```

   It fails on a changed, added, or missing file. It needs only Node, so it can run before an install.

Never edit the copy. What an app adds comes through a door: a theme file, content, the engine's adapter, its places and layouts, its own surfaces, and its dock plugs. A missing door is added to the base, as a release. Read `wxbase/README.md` after each pull. It says what an app has to know that is not a door.

To update, run the pull again with `--at HEAD`. It prints the upgrade note of every release between the one your lock holds and the new one, oldest first. Without `--at`, the pull fetches the commit your lock names. An app may keep only `wxbase/wxbase.lock.json` in git and pull the rest on each clone.

## Releases

Each release has a 0.x number and an upgrade note for a build agent, in `releases/`. The second number moves for a change an app has to act on. The third moves for one it need not. Newest first:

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
