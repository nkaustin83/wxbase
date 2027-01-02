#!/usr/bin/env node
// Pulls a read-only copy of the WX base's packages into an app, with a lock. Step 1.33, and the fetch, step 1.36.
// Nate's pick 22, Dec 7: "A read-only copy pulled by one script, with a lock. A check fails on a hand edit."
// And his words: "We need a way to update any WX based app when I update/upgrade the vanilla WX base."
// And his answer on base-fetch-who, Dec 8: "WX writes it: the pull script gains --from <public repo address>, and
// Lines commits that one script". So this file runs alone, with only Node and git: it imports nothing of its own.
//
//   node <WX>/tools/base/pull.mjs --into <app>                       the base as committed now, from WX itself
//   node <WX>/tools/base/pull.mjs --into <app> --at <commit>         the base at one commit
//   node pull.mjs --into <app> --from <address>                      from the base's public snapshot, at the commit
//                                                                    the app's lock names, or its newest if none
//   node pull.mjs --into <app> --from <address> --at <commit|HEAD>   from the snapshot, at one commit
//   add --manager npm or --manager pnpm when the pull reads the app's package manager wrong. Step 2.16
//   add --discard-edits to throw away hand edits in the app's copy, which the pull refuses by default
//
// What it writes, in <app>/wxbase/:
//   packages/<name>/       each package as committed at that commit. Test files stay in the base, where they run.
//                          In package.json, catalog: becomes the version the base's catalog names, as a publish
//                          would. workspace:* stays for pnpm, so the app's workspace links the packages to each
//                          other. npm refuses workspace:*, so for npm each one is a file: path beside it, and what
//                          only the base's own work needs is left out.
//   tsconfig.base.json     the base's, which each package's tsconfig extends
//   check.mjs              the check: node wxbase/check.mjs fails on a changed, added, or missing file
//   README.md, .gitattributes   what the copy is, and no line-ending change in the app's git
//   LICENSE                the base's MIT license, when the commit has one. Nate's pick 25, Dec 7: "MIT, the same as Lines."
//   wxbase.lock.json       the base's commit, where it came from, and a hash of every file above
// Every file is read only. Nothing is read from a working tree: only what is committed, so the copy is exactly the
// commit the lock names. Pulled again at the lock's own commit, every file must match the lock's hash, or nothing is
// pulled.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** WX, when this file sits in WX's tools/base. In an app that commits this one file, there is no WX here. */
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const COPY = "wxbase";
const IS_TEST = /\.test\.(ts|tsx|mts|js|mjs)$/;
const DEP_FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
/**
 * Step 2.46: what the npm copy asks for as a range, from the oldest the base is checked on. npm then uses the app's own when it fits.
 * With one exact version, an app that held another zod got two: 44 KB more for each person, and three type errors.
 */
export const RANGES = { zod: "^4.0.17" };
/** A whole commit id, SHA-1 or SHA-256. A fetch names its commit in full. */
const FULL = /^([0-9a-f]{40}|[0-9a-f]{64})$/;
/** Files the pull writes itself. Their bytes follow the pull script, not the commit, so a hash check skips them. */
const WRITTEN = new Set(["README.md", ".gitattributes"]);

export const gitIn = (cwd) => (args, opts = {}) => execFileSync("git", args, { cwd, maxBuffer: 256e6, windowsHide: true, ...opts });

// ---- From here to the end mark, pull.mjs holds the same lines, so it runs alone. A test holds the two the same. ----
export const LOCK = "wxbase.lock.json";
// Made by installing, never by a person. pnpm puts node_modules inside each workspace package.
const SKIP_DIRS = new Set(["node_modules", ".turbo"]);

export const hashOf = (bytes) => "sha256:" + crypto.createHash("sha256").update(bytes).digest("hex");

/** Every file under dir, as paths with forward slashes, relative to dir. */
export function filesIn(dir) {
  const out = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(r);
      } else out.push(r);
    }
  };
  walk("");
  return out.sort();
}

/**
 * Compares the copy in dir with its lock.
 * A copy that holds only its lock, as an app keeps it in git, is not pulled yet: `unpulled`. Not a hand edit.
 * @returns {{ ok: boolean, lock: any, changed: string[], added: string[], gone: string[], unpulled?: boolean, problem?: string }}
 */
export function verify(dir) {
  const lockPath = path.join(dir, LOCK);
  if (!fs.existsSync(lockPath)) return { ok: false, lock: null, changed: [], added: [], gone: [], problem: `There is no ${LOCK} in ${dir}. Pull the base with its script.` };
  let lock;
  try {
    lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
  } catch {
    return { ok: false, lock: null, changed: [], added: [], gone: [], problem: `${LOCK} is not a lock the pull script wrote. Pull the base again.` };
  }
  if (lock?.kind !== "wxbase-lock" || !lock.files || typeof lock.files !== "object") {
    return { ok: false, lock: null, changed: [], added: [], gone: [], problem: `${LOCK} is not a lock the pull script wrote. Pull the base again.` };
  }
  const found = new Set(filesIn(dir).filter((f) => f !== LOCK));
  const changed = [];
  const gone = [];
  for (const [file, hash] of Object.entries(lock.files)) {
    if (!found.has(file)) gone.push(file);
    else if (hashOf(fs.readFileSync(path.join(dir, file))) !== hash) changed.push(file);
    found.delete(file);
  }
  const added = [...found];
  // Lines' door missing list, item 2, Dec 8: "a lock with no files counts as not yet pulled."
  const unpulled = gone.length > 0 && gone.length === Object.keys(lock.files).length && !added.length;
  return { ok: !changed.length && !added.length && !gone.length, lock, changed, added, gone, ...(unpulled ? { unpulled: true } : {}) };
}

/** The result in plain words, one line each. */
export function describe(dir, r) {
  if (r.problem) return [r.problem];
  const at = String(r.lock.base?.commit ?? "").slice(0, 7);
  if (r.ok) return [`The base's copy matches its lock: ${Object.keys(r.lock.files).length} files, at the base's commit ${at}.`];
  if (r.unpulled) {
    const from = r.lock.base?.from;
    // Step 1.36: a lock made from the base's public snapshot names it, and the pull fetches from it at the lock's commit.
    const how = from ? `node <the pull script> --into <this app> --from ${from}` : `node <WX>/tools/base/pull.mjs --into <this app> --at ${at}`;
    return [`Only the lock is here, at the base's commit ${at}. The copy is not pulled yet. Pull it: ${how}`];
  }
  const lines = [`The base's copy does not match its lock, at the base's commit ${at}. An app never edits base code.`];
  for (const f of r.changed) lines.push(`  changed: ${f}`);
  for (const f of r.added) lines.push(`  added:   ${f}`);
  for (const f of r.gone) lines.push(`  gone:    ${f}`);
  lines.push("What your app needs goes in where the base lets an app give it something. Its guides name each such place. If none fits, write down what is missing, for the people who make the base. Then pull the base again, with --discard-edits.");
  return lines;
}
// ---- The end mark. ----

/** Every file's bytes at a commit, read in one git call. */
export function readAt(git, commit, files) {
  const out = git(["cat-file", "--batch"], { input: files.map((f) => `${commit}:${f}\n`).join("") });
  const bytes = new Map();
  let i = 0;
  for (const f of files) {
    const nl = out.indexOf(10, i);
    const head = out.subarray(i, nl).toString("utf8").split(" ");
    if (head[1] !== "blob") throw new Error(`${f} is not in the base at ${commit.slice(0, 7)}.`);
    const size = Number(head[2]);
    bytes.set(f, out.subarray(nl + 1, nl + 1 + size));
    i = nl + 1 + size + 1;
  }
  return bytes;
}

/** The base's catalog: each name and the version every package uses. From pnpm-workspace.yaml at the commit. */
export function catalogOf(yaml) {
  const lines = yaml.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((l) => /^catalog:\s*$/.test(l));
  const catalog = {};
  if (start < 0) return catalog;
  for (const l of lines.slice(start + 1)) {
    if (/^\S/.test(l)) break;
    const m = /^\s+("?)([^":\s][^":]*)\1:\s*("?)([^"\s#]+)\3/.exec(l);
    if (m) catalog[m[2]] = m[4];
  }
  return catalog;
}

/** The package managers a copy can be written for. Yarn from 2 on and Bun read what pnpm does. */
export const MANAGERS = ["pnpm", "npm"];

/**
 * Step 2.16: which package manager the app uses. The nearest folder that says so, from the app up to the top of its repo:
 * by its packageManager field first, then by its lock file. Null when nothing says. With no repo, only the app's own folder
 * is read: a lock file left in a home folder says nothing about the app.
 */
export function managerOf(app) {
  const up = [path.resolve(app)];
  while (path.dirname(up.at(-1)) !== up.at(-1)) up.push(path.dirname(up.at(-1)));
  const top = up.findIndex((dir) => fs.existsSync(path.join(dir, ".git")));
  for (const dir of up.slice(0, Math.max(top, 0) + 1)) {
    const has = (f) => fs.existsSync(path.join(dir, f));
    let named = "";
    try {
      named = String(JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).packageManager ?? "");
    } catch {}
    if (named) return named.startsWith("npm@") ? "npm" : "pnpm";
    if (["pnpm-lock.yaml", "pnpm-workspace.yaml", "yarn.lock", "bun.lock", "bun.lockb"].some(has)) return "pnpm";
    if (["package-lock.json", "npm-shrinkwrap.json"].some(has)) return "npm";
  }
  return null;
}

/**
 * A package.json as a publish would write it: catalog: becomes its version. For npm, given each package's folder by its
 * name, workspace:* becomes the folder beside it. Never a version: npm would look for that in the public registry when the
 * app has not linked the package, and take whatever is there under that name.
 *
 * Step 2.16: what the app brings, like React, is not in the copy's own devDependencies too. pnpm installs those for each package,
 * so an app on React 19.2.4 got a second React for the base, and two in one page can break it.
 *
 * Step 2.46: for npm, what RANGES names is asked for as a range, so npm uses the app's own when it fits.
 *
 * Step 2.41: what an app may bring or not, like better-auth, is not named for pnpm at all. pnpm installs it for the copy even so, and an
 * app that signs nobody in got 9 packages it never uses. The copy lies inside the app, so it finds the app's own.
 */
export function resolvePackageJson(text, catalog, file, folders) {
  const pkg = JSON.parse(text);
  if (folders) {
    delete pkg.devDependencies;
    for (const field of DEP_FIELDS) {
      for (const [name, range] of Object.entries(pkg[field] ?? {})) {
        if (!String(range).startsWith("workspace:")) continue;
        if (!folders[name]) throw new Error(`${file} asks for ${name}, and the base has no such package.`);
        pkg[field][name] = `file:../${folders[name]}`;
      }
    }
  }
  for (const name of Object.keys(pkg.peerDependencies ?? {})) delete pkg.devDependencies?.[name];
  if (!folders && pkg.peerDependenciesMeta) {
    for (const [name, m] of Object.entries(pkg.peerDependenciesMeta)) if (m.optional) delete pkg.peerDependencies?.[name];
    delete pkg.peerDependenciesMeta;
  }
  for (const field of DEP_FIELDS) {
    for (const [name, range] of Object.entries(pkg[field] ?? {})) {
      if (range !== "catalog:" && range !== "catalog:default") continue;
      if (!catalog[name]) throw new Error(`${file} asks the catalog for ${name}, and the base's catalog has no ${name}.`);
      pkg[field][name] = folders && RANGES[name] ? RANGES[name] : catalog[name];
    }
  }
  return JSON.stringify(pkg, null, 2) + "\n";
}

/**
 * The build tools the copy's README names with a version. No package uses them, so the snapshot keeps them in its catalog
 * by this list. Step 1.79: until 0.7.7 it did not, and a copy pulled from wxbase had words where the two numbers belong.
 */
export const TOLD_VERSIONS = ["@vitejs/plugin-react", "oxc-transform-react"];

/**
 * Step 1.39: what an app has to know that is not a door, in the base's own words. Lines found these on its first
 * pulls, in its door missing list under "Not a door, but an app has to know", Dec 8. The versions are the base's
 * catalog's at the commit.
 */
const toKnow = (catalog) => {
  const v = (name) => catalog[name] ?? "the base's catalog's version";
  return `
## What an app has to know, that is not a door

- The CSS: Tailwind 4, and two lines. \`@import "tailwindcss"\`, then \`@import "@wxbase/shell/all.css"\`. That sheet is from release 0.10.0. It brings the fonts and every sheet in its order, and tells Tailwind where the parts' classes are, even when git ignores this folder. An app that imports them one by one may stay so. Their order is \`@wxbase/tokens/tailwind.css\`, \`@wxbase/tokens/fonts.css\`, \`@wxbase/ui/ui.css\`, \`@wxbase/shell/shell.css\`, \`@wxbase/shell/page.css\`, with an \`@source\` for \`${COPY}/packages/shell/src\` and one for \`${COPY}/packages/ui/src\`. An app that draws the page of \`@wxbase/sign-in\` adds one for \`${COPY}/packages/sign-in/src\`.
- The app's own tools: keep the copy out of its Tailwind sheet, its type check, its lint and its formatter. The pull says which lines are missing, each time it runs.
- TypeScript: when the app's tsconfig.json takes in the whole folder, add \`${COPY}\` to its \`exclude\`. One that takes in only \`src\` needs nothing. What the app imports is still checked. The test kit asks for \`@playwright/test\`, which an app may not have.
- \`AppMount\` draws in a browser only. In Next.js, load it with \`dynamic\` and \`ssr: false\`, from a file that starts with "use client".
- The React compiler is not required. The base is written for it, so turn it on if you can. In Next.js, set \`reactCompiler: true\` and install \`babel-plugin-react-compiler\`. In Vite, build the way the base's lab builds, with \`@vitejs/plugin-react\` ${v("@vitejs/plugin-react")} and its compiler on, and \`oxc-transform-react\` held at ${v("oxc-transform-react")}.
- Icons come only through \`Icon\` from \`@wxbase/ui\`, which holds HugeIcons' free set. Do not import HugeIcons yourself.
- The page's viewport tag: \`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">\`. Without viewport-fit=cover, the shell's room for a phone's home bar reads 0. The last part keeps the chat's foot above the keyboard on Android.
- The rail's mark as an image: its box is a square of 32 px under both spacings, and starts on a whole device pixel. An svg mark the app imports, so its build makes a data address of it, is drawn at exactly the screen's device size. A mark drawn on an 8 by 8 grid can be sharp at pixel ratios 1, 1.25, 1.5, and 2, where 32 px times the ratio is a multiple of 8. The base's checks find it so in Chrome on Windows. Check it on the systems your app runs on. The image comes from the page's own origin, or a data address the app's build made. Any other draws nothing.
`;
};

const README = (commit, licensed, from, catalog = {}, manager = "pnpm") => `# The WX base, read only

This folder is a copy of the WX base's packages, at the base's commit ${commit.slice(0, 7)}.
The pull script wrote it. Never edit a file here.

- **An app that already has pages starts at [its own guide](packages/shell/start/into-an-app-with-screens.md).** Its old pages stay as they are.
- **A new app starts at [packages/shell/start](packages/shell/start/README.md).** It is the smallest app that draws the workspace, with two files to copy, and it says how the page reads what an app gives it.
- Check it: \`node ${COPY}/check.mjs\`. It fails on a changed, added, or missing file.
- Update it: ${from ? `run the pull script again, \`node <the pull script> --into <this app> --from ${from} --at HEAD\`` : "run the base's pull script again, `node <WX>/tools/base/pull.mjs --into <this app>`"}.
- It is written for ${manager}. ${manager === "npm" ? `The app's package.json names each package it imports by its folder, like \`"@wxbase/shell": "file:${COPY}/packages/shell"\`.` : `The app's \`pnpm-workspace.yaml\` lists \`${COPY}/packages/*\`.`} For another package manager, pull again with \`--manager npm\` or \`--manager pnpm\`.
- Need something the base does not offer? Everything an app adds comes through a door, and each is a prop of \`AppMount\`: the engine's adapter (\`seam\`), its places and layouts (\`places\`), its own surfaces (\`surfaces\`), its dock plug (\`plug\`), its looks (\`looks\`), and what a person keeps (\`kept\`). If a door is missing, put it on the door missing list for the base. Do not cut a hole in this copy.
- The page: put \`AppMount\` in \`ShellPage\`, and \`tokensCss()\` from \`@wxbase/tokens\` in a \`<style>\` on the page. Without that style the page draws with no look, and nothing fails.
- An app's own look: \`lookSet([yourTheme])\` from \`@wxbase/tokens\`. Pass it to \`tokensCss\`, give its ids to \`parseSettings\` and \`settingsStore\`, and pass it to \`SettingsPanel\` as \`looks\`. Check the file in your own checks with \`lookProblems\`.
- The lane's word for a job: \`createLane({ ..., noun: "rule" })\`.
- In git, keep the whole copy, or only \`${COPY}/${LOCK}\`. With only the lock, pull before each install, since the app names folders that are not there until then. A copy that holds only its lock is pulled again with no --discard-edits.
${licensed ? "- The base is MIT licensed. Its LICENSE is in this folder.\n" : ""}${toKnow(catalog)}`;

// ---------- Step 2.46, item 77: what the app keeps the copy out of ----------
const readOr = (f, or = "") => {
  try {
    return fs.readFileSync(f, "utf8");
  } catch {
    return or;
  }
};
const STRING = String.raw`"(?:\\.|[^"\\])*"`;
/** A tsconfig, which may hold comments and a last comma. Null when it can't be read. */
const jsonc = (text) => {
  const bare = text.replace(new RegExp(`(${STRING})|//[^\n]*|/\\*[\\s\\S]*?\\*/`, "g"), "$1").replace(new RegExp(`(${STRING})|,(?=\\s*[}\\]])`, "g"), "$1");
  try {
    return JSON.parse(bare);
  } catch {
    return null;
  }
};
/** Built, installed or the copy itself: no sheet of the app's own is in there. */
const NOT_OURS = new Set(["node_modules", COPY, "dist", "build", "out", "coverage"]);
function sheetsIn(app, rel = "", out = []) {
  let all = [];
  try {
    all = fs.readdirSync(path.join(app, rel), { withFileTypes: true });
  } catch {}
  for (const e of all) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (!e.name.startsWith(".") && !NOT_OURS.has(e.name)) sheetsIn(app, r, out);
    } else if (e.name.endsWith(".css")) out.push(r);
  }
  return out;
}

/**
 * Four tools of an app read every file it has, and the copy is now one of them: its Tailwind sheet, its type check, its lint and its
 * formatter. Each is looked for in the app's folder. One that is there, and does not leave the copy out yet, gets the line to add.
 * Nothing in the app is changed.
 * @returns {{ file: string, where: string, line: string, why: string }[]}
 */
export function keepOut(app) {
  const out = [];
  const names = COPY.replace(/\W/g, "\\$&");
  const says = (text) => new RegExp(`(^|[^\\w-])${names}([^\\w-]|$)`, "m").test(text);
  const here = (f) => fs.existsSync(path.join(app, f));
  // Tailwind and Prettier leave out what git ignores, so an app that keeps only the lock in git needs no line for those two.
  let ignored = false;
  try {
    gitIn(app)(["check-ignore", "-q", `${COPY}/packages/shell/package.json`], { stdio: "ignore" });
    ignored = true;
  } catch {}

  for (const f of ignored ? [] : sheetsIn(app)) {
    // Without its comments. A path in quotes may hold /**/, which is none.
    const css = readOr(path.join(app, f)).replace(/("[^"]*"|'[^']*')|\/\*[\s\S]*?\*\//g, "$1");
    const own = /@import\s+(?:url\(\s*)?["']tailwindcss["']([^;]*);/.exec(css);
    // A sheet that brings the base's own draws WX, and has to read the copy.
    if (!own || /@import\s+["']@wxbase\//.test(css)) continue;
    const from = path.dirname(path.join(app, f));
    const base = /source\(\s*(none|["'][^"']*["'])\s*\)/.exec(own[1])?.[1];
    if (base === "none") continue;
    if (base && path.relative(path.resolve(from, base.slice(1, -1)), path.join(app, COPY)).startsWith("..")) continue;
    // A path is read from the sheet's own folder, so a sheet that moved takes its line to another place, and Tailwind says nothing of it.
    const nots = [...css.matchAll(/@source\s+not\s+["']([^"']*)["']/g)].map((m) => m[1]);
    const holds = (p) => {
      const plain = p.replace(/(^|\/)[^/]*[*?{[].*$/, "");
      return (plain === p || says(p)) && !path.relative(path.resolve(from, plain), path.join(app, COPY)).startsWith("..");
    };
    if (nots.some(holds)) continue;
    const to = path.relative(from, path.join(app, COPY)).split(path.sep).join("/");
    const astray = nots.find(says);
    const why = "the pages on this sheet would load WX's classes too";
    out.push({ file: f, where: astray ? `in place of the one with "${astray}", which leads elsewhere` : "under its tailwindcss import", line: `@source not "${to.startsWith(".") ? to : `./${to}`}";`, why });
  }

  if (here("tsconfig.json")) {
    const own = jsonc(readOr(path.join(app, "tsconfig.json"))) ?? {};
    // A field the app's file does not have comes from the file it extends.
    const first = [own.extends ?? []].flat().filter((e) => e.startsWith(".")).at(-1);
    const from = first ? (jsonc(readOr(path.join(app, first.endsWith(".json") ? first : `${first}.json`))) ?? {}) : {};
    const include = own.include ?? from.include;
    const exclude = own.exclude ?? from.exclude;
    const files = own.files ?? from.files;
    const reaches = include ? include.some((i) => /^(\.\/)?(\*|\.?$)/.test(i) || says(i)) : !files;
    if (reaches && !(exclude ?? []).some(says)) out.push({ file: "tsconfig.json", where: "in exclude", line: exclude ? `"${COPY}"` : `"exclude": ["node_modules", "${COPY}"]`, why: "what you import from the copy is checked all the same" });
  }

  const flat = ["js", "mjs", "cjs", "ts", "mts", "cts"].map((e) => `eslint.config.${e}`).find(here);
  if (flat) {
    if (!says(readOr(path.join(app, flat)))) out.push({ file: flat, where: "in its list", line: `{ ignores: ["${COPY}/**"] }`, why: "it is the base's code, by the base's rules" });
  } else if (["", ".js", ".cjs", ".json", ".yml", ".yaml"].some((e) => here(`.eslintrc${e}`)) && !says(readOr(path.join(app, ".eslintignore")))) {
    out.push({ file: ".eslintignore", where: "on a line of its own", line: COPY, why: "it is the base's code, by the base's rules" });
  }

  const pkg = jsonc(readOr(path.join(app, "package.json"))) ?? {};
  const formats = pkg.prettier || pkg.dependencies?.prettier || pkg.devDependencies?.prettier || (fs.existsSync(app) && fs.readdirSync(app).some((f) => /^(\.prettierrc|prettier\.config)(\.|$)/.test(f)));
  if (formats && !ignored && !says(readOr(path.join(app, ".prettierignore")))) out.push({ file: ".prettierignore", where: "on a line of its own", line: COPY, why: "it would rewrite the copy, and the copy's check would fail" });
  return out;
}

/** The copy's README, as the pull writes it. Exported for its check. */
export const readmeOf = README;

/** Makes a file writable again, so it can be replaced or removed. */
const writable = (f) => {
  try {
    fs.chmodSync(f, 0o644);
  } catch {}
};

/** Whether dir is the WX base: a git repo with the base's packages and its copy's check. */
const isBase = (dir) => {
  if (!fs.existsSync(path.join(dir, "tools/base/check-copy.mjs")) || !fs.existsSync(path.join(dir, "packages"))) return false;
  try {
    gitIn(dir)(["rev-parse", "--git-dir"], { stdio: ["ignore", "pipe", "ignore"] });
    return true;
  } catch {
    return false;
  }
};

/**
 * Fetches the base's public snapshot at one commit, or at its newest with HEAD, into a new folder, with only git.
 * Step 1.36. Planning's note, Dec 7: "A fresh snapshot with no history has commit ids of its own. A lock made by
 * pulling from the private WX repo names a commit no judge can reach." So the words for that case say what to do.
 * @returns {{ dir: string, commit: string }} the folder, a bare repo the caller removes, and the commit, in full
 */
export function fetchSnapshot(from, at) {
  if (typeof from !== "string" || !from.trim() || from.startsWith("-")) throw new Error("Name the base's snapshot with --from and its address, like https://github.com/<owner>/<repo>.git.");
  if (at !== "HEAD" && !FULL.test(at)) throw new Error(`Give the snapshot's commit in full, as a lock holds it. ${at} is not one.`);
  // No prompt for a password: a public snapshot needs none, and a prompt would hang a build.
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
  const quiet = { env, windowsHide: true, stdio: /** @type {const} */ (["ignore", "pipe", "pipe"]) };
  let head;
  try {
    head = execFileSync("git", ["ls-remote", "--", from, "HEAD"], { ...quiet, encoding: "utf8", timeout: 120_000 }).split(/\s/)[0] ?? "";
  } catch {
    throw new Error(`The base's snapshot at ${from} cannot be reached. Check the address, and that the repo is public.`);
  }
  if (!FULL.test(head)) throw new Error(`${from} answered, but it holds no commit. Is it the base's snapshot?`);
  if (at !== "HEAD" && at.length !== head.length) throw new Error(`${at} is not a commit id of the kind ${from} uses. Is the lock from another repo?`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wxbase-fetch-"));
  const git = gitIn(dir);
  const fetch = (...what) => git(["fetch", "-q", ...what], { ...quiet, timeout: 600_000 });
  try {
    git(["init", "-q", "--bare", `--object-format=${head.length === 40 ? "sha1" : "sha256"}`], quiet);
    if (at === "HEAD") fetch("--depth", "1", "--", from, "HEAD");
    else {
      try {
        fetch("--depth", "1", "--", from, at);
      } catch {
        // A host that will not hand over one commit by its id: take its branches, and look for the commit there.
        try {
          fetch("--", from, "+refs/heads/*:refs/heads/*");
        } catch {
          throw new Error(`The base's snapshot at ${from} could not be fetched.`);
        }
      }
    }
    let commit;
    try {
      commit = git(["rev-parse", "--verify", "--quiet", `${at === "HEAD" ? "FETCH_HEAD" : at}^{commit}`], { ...quiet, encoding: "utf8" }).trim();
    } catch {
      throw new Error(`The snapshot at ${from} has no commit ${at.slice(0, 7)}. A lock made by pulling from WX's own repo names a commit only WX has. Pull once with --from ${from} --at HEAD, and keep that lock.`);
    }
    return { dir, commit };
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
}

/**
 * Pulls the base at a commit into an app: from WX itself, or with `from`, from the base's public snapshot.
 * `at` is a commit, or HEAD for the newest. From WX it defaults to HEAD. From the snapshot it defaults to the commit the
 * app's lock names, so a fresh clone of the app gets exactly what its lock says, or to HEAD when there is no lock.
 * The copy is written for the app's package manager: `manager`, or what the app's own files say, or what its lock says.
 * @param {{ into: string, at?: string, from?: string, discardEdits?: boolean, manager?: string }} opts
 * @returns {{ commit: string, manager: string, told: boolean, from: string | null, files: number, packages: Record<string,string>, release: string | null, before: string | null, diff: { changed: string[], added: string[], removed: string[] } | null, notes: string[], upgrade: { version: string, date: string, note: string }[], unpulled: boolean }}
 */
export function pull({ into, at, from, discardEdits = false, manager: asked }) {
  if (asked !== undefined && !MANAGERS.includes(asked)) throw new Error(`Say --manager npm or --manager pnpm. ${asked} is not one. Yarn from 2 on and Bun read what pnpm does.`);
  const app = path.resolve(into);
  if (!fs.existsSync(app) || !fs.statSync(app).isDirectory()) throw new Error(`There is no folder at ${app}. Name the app's folder with --into.`);
  if (!from) {
    if (!isBase(HERE)) throw new Error("This pull script is not inside the WX base, so there is no base here to pull from. Fetch the base's public snapshot: add --from and its address.");
    if (path.relative(HERE, app) === "" || !path.relative(HERE, app).startsWith("..")) throw new Error("The app's folder is inside the base. Pull into an app, not into WX.");
  }

  const dest = path.join(app, COPY);
  let before = null;
  let unpulled = false;
  if (fs.existsSync(dest)) {
    const r = verify(dest);
    if (r.problem) throw new Error(`${dest} is there, and it was not made by this script: ${r.problem} Move it away, then pull again.`);
    // A copy that holds only its lock is pulled again, at the commit asked for. Nothing in it can be a hand edit.
    if (!r.ok && !r.unpulled && !discardEdits) throw new Error([...describe(dest, r), "Nothing was pulled. To throw these edits away, run the pull again with --discard-edits."].join("\n"));
    before = r.lock;
    unpulled = r.unpulled === true;
  }

  const said = asked ?? managerOf(app) ?? (before ? (before.manager ?? "pnpm") : null);
  const manager = said ?? "pnpm";

  let base = HERE;
  let fetched = null;
  let commit;
  if (from) {
    fetched = fetchSnapshot(from, at ?? before?.base?.commit ?? "HEAD");
    base = fetched.dir;
    commit = fetched.commit;
  } else {
    try {
      commit = gitIn(HERE)(["rev-parse", "--verify", "--quiet", `${at ?? "HEAD"}^{commit}`], { encoding: "utf8" }).trim();
    } catch {
      throw new Error(`The base has no commit ${at}.`);
    }
  }
  try {
    return { ...write(gitIn(base), { dest, commit, from: from ?? null, before, unpulled, manager }), manager, told: said !== null };
  } finally {
    if (fetched) fs.rmSync(fetched.dir, { recursive: true, force: true });
  }
}

/** Reads the base at the commit and writes the copy and its lock. */
function write(git, { dest, commit, from, before, unpulled, manager }) {
  const listed = git(["ls-tree", "-r", "--name-only", commit, "--", "packages", "tsconfig.base.json", "LICENSE", "pnpm-workspace.yaml", "tools/base/check-copy.mjs", "releases"], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
  if (!listed.includes("tools/base/check-copy.mjs")) throw new Error(`The base at ${commit.slice(0, 7)} is older than its pull script. Pull a newer commit.`);
  const shipped = listed.filter((f) => (f.startsWith("packages/") && !IS_TEST.test(f)) || f === "tsconfig.base.json" || f === "LICENSE");
  const notesListed = listed.filter((f) => f.startsWith("releases/"));
  const bytes = readAt(git, commit, [...shipped, "pnpm-workspace.yaml", "tools/base/check-copy.mjs", ...notesListed]);
  const catalog = catalogOf(bytes.get("pnpm-workspace.yaml").toString("utf8"));

  const isPackageJson = (f) => /^packages\/[^/]+\/package\.json$/.test(f);
  const folders = manager === "npm" ? Object.fromEntries(shipped.filter(isPackageJson).map((f) => [JSON.parse(bytes.get(f).toString("utf8")).name, f.split("/")[1]])) : undefined;

  /** @type {Map<string, Buffer>} the copy's files, by their path inside wxbase/ */
  const files = new Map();
  const packages = {};
  for (const f of shipped) {
    let b = bytes.get(f);
    if (isPackageJson(f)) {
      const text = resolvePackageJson(b.toString("utf8"), catalog, f, folders);
      const pkg = JSON.parse(text);
      packages[pkg.name] = pkg.version;
      b = Buffer.from(text);
    }
    files.set(f, b);
  }
  files.set("check.mjs", bytes.get("tools/base/check-copy.mjs"));
  files.set("README.md", Buffer.from(README(commit, files.has("LICENSE"), from, catalog, manager)));
  files.set(".gitattributes", Buffer.from("# The lock hashes these bytes. Git must never change their line endings.\n* -text\n"));

  // Pulled again at the lock's own commit, the base must be what the lock hashed. Checked before anything is removed.
  // An app that moved to another package manager gets its package.json files written anew, so those are not compared.
  if (before && before.base?.commit === commit) {
    const moved = (before.manager ?? "pnpm") !== manager;
    const off = [...files].filter(([f, b]) => !WRITTEN.has(f) && !(moved && isPackageJson(f)) && before.files[f] && before.files[f] !== hashOf(b)).map(([f]) => `  ${f}`);
    if (off.length) throw new Error([`The base at ${commit.slice(0, 7)} does not match the lock's hashes, though the lock names that commit:`, ...off, "Nothing was pulled."].join("\n"));
  }

  // Out with the old copy, files the pull wrote and any hand edit alike. Installed folders stay.
  if (before) {
    const r = verify(dest);
    for (const f of [...Object.keys(before.files), ...r.added]) {
      const p = path.join(dest, f);
      if (fs.existsSync(p)) {
        writable(p);
        fs.rmSync(p);
      }
    }
    writable(path.join(dest, LOCK));
  }

  const lock = {
    kind: "wxbase-lock",
    about: "The WX base's packages, pulled read only by the base's pull script. Never edit a file in this folder. node wxbase/check.mjs checks every file against this lock.",
    base: { commit, ...(from ? { from } : {}), ...(releaseOf(packages) ? { release: releaseOf(packages) } : {}), packages },
    // Named only for npm, so a pnpm app's lock reads as it always has.
    ...(manager === "npm" ? { manager } : {}),
    files: {},
  };
  for (const [f, b] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const p = path.join(dest, f);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, b);
    fs.chmodSync(p, 0o444);
    lock.files[f] = hashOf(b);
  }
  fs.writeFileSync(path.join(dest, LOCK), JSON.stringify(lock, null, 2) + "\n");
  fs.chmodSync(path.join(dest, LOCK), 0o444);

  let diff = null;
  const notes = [];
  if (before) {
    const was = before.files;
    const now = lock.files;
    diff = {
      changed: Object.keys(now).filter((f) => was[f] && was[f] !== now[f]),
      added: Object.keys(now).filter((f) => !was[f]),
      removed: Object.keys(was).filter((f) => !now[f]),
    };
    if (before.base?.commit && before.base.commit !== commit) {
      try {
        const log = git(["log", "--format=%h %s", `${before.base.commit}..${commit}`, "--", "packages", "tsconfig.base.json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
        if (log) notes.push(...log.split("\n"));
      } catch {
        notes.push(`The base's commit ${String(before.base.commit).slice(0, 7)} is not in ${from ? "what was fetched" : "this base's history"}, so there is no list of what changed.`);
      }
    }
  }
  // Step 1.40: every upgrade note between the release the app's lock holds and the one it takes, oldest first.
  const upgrade = before ? notesBetween(bytes, releaseOf(before.base?.packages ?? {}) ?? "0.0.0", releaseOf(packages)) : [];
  return { commit, from, files: files.size, packages, release: releaseOf(packages), before: before?.base?.commit ?? null, diff, notes, upgrade, unpulled };
}

/** The release the packages carry: their one number, when it is not 0.0.0. Row P8, step 1.40. */
function releaseOf(packages) {
  const v = [...new Set(Object.values(packages))];
  return v.length === 1 && v[0] !== "0.0.0" ? v[0] : null;
}

/** Orders two 0.x numbers. tools/base/release.mjs holds the same. */
function compareVersions(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

/** The upgrade notes after `from`, up to and with `to`, oldest first, from the base's releases at the commit. */
function notesBetween(bytes, from, to) {
  const list = bytes.get("releases/releases.json");
  if (!list || !to) return [];
  return JSON.parse(list.toString("utf8"))
    .releases.filter((r) => compareVersions(r.version, from) > 0 && compareVersions(r.version, to) <= 0)
    .sort((a, b) => compareVersions(a.version, b.version))
    .map((r) => ({ version: r.version, date: r.date, note: (bytes.get(`releases/${r.version}.md`) ?? Buffer.from("")).toString("utf8").trim() }));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const val = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const into = val("--into");
  if (!into) {
    console.error("Say which app to pull into: node pull.mjs --into <app folder> [--from <the snapshot's address>] [--at <commit>] [--manager npm|pnpm] [--discard-edits]");
    process.exit(1);
  }
  try {
    const from = val("--from");
    const r = pull({ into, at: val("--at"), from, discardEdits: args.includes("--discard-edits"), ...(args.includes("--manager") ? { manager: val("--manager") ?? "" } : {}) });
    const short = r.commit.slice(0, 7);
    const names = Object.entries(r.packages).map(([n, v]) => `${n} ${v}`);
    console.log(`Pulled the WX base at ${short}${r.from ? ` from ${r.from}` : ""} into ${path.join(path.resolve(into), COPY)}: ${names.length} packages, ${r.files} files, read only.`);
    console.log(`  ${names.join(", ")}`);
    if (r.release) console.log(`Release ${r.release}.`);
    if (!r.told) console.log("Nothing here says which package manager the app uses, so the copy is written for pnpm. For npm, pull again with --manager npm.");
    else if (r.manager === "npm") console.log("Written for npm.");
    if (r.unpulled) console.log(`The copy held only its lock, at ${String(r.before).slice(0, 7)}. It is pulled now.`);
    if (r.diff) {
      const n = (k) => `${k} ${k === 1 ? "file" : "files"}`;
      console.log(`Since the last pull, at ${String(r.before).slice(0, 7)}: ${n(r.diff.changed.length)} changed, ${r.diff.added.length} added, ${r.diff.removed.length} removed.`);
      if (r.notes.length) console.log("What changed in the base's packages:\n" + r.notes.map((n) => "  " + n).join("\n"));
      if (r.upgrade.length) {
        console.log(`\nThe upgrade notes since your lock's release, oldest first. Read each before you build: ${r.upgrade.map((u) => u.version).join(", ")}.`);
        for (const u of r.upgrade) console.log(`\n---- ${u.version}, ${u.date} ----\n${u.note || "This release has no note."}`);
        console.log("\n---- the end of the notes ----");
      }
    } else {
      const link = r.manager === "npm" ? `in package.json, name each package you import by its folder, like "@wxbase/shell": "file:${COPY}/packages/shell", run npm install` : `list ${COPY}/packages/* in pnpm-workspace.yaml, run pnpm install`;
      console.log(`First pull. In the app: ${link}, and add node ${COPY}/check.mjs to the app's checks.`);
    }
    const keep = keepOut(path.resolve(into));
    if (keep.length) {
      console.log(`\nThese tools of the app read the copy too. Add ${keep.length === 1 ? "this line" : `these ${keep.length} lines`}. The pull changes nothing of yours.`);
      for (const k of keep) console.log(`  ${k.file}, ${k.where}: ${k.why}.\n    ${k.line}`);
    }
    if (!from) {
      const git = gitIn(HERE);
      const dirty = git(["status", "--porcelain", "--", "packages", "tsconfig.base.json", "pnpm-workspace.yaml"], { encoding: "utf8" }).trim();
      if (r.commit === git(["rev-parse", "HEAD"], { encoding: "utf8" }).trim() && dirty) {
        console.log("The base has changes that are not committed. They are not in the copy. Commit them in the base, then pull again.");
      }
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
