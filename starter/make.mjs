// Makes a whole app on the WX base in one line, with accounts: npx -y github:nkaustin83/wxbase my-app. Step 2.63.
// It asks nothing. It writes into a new or an empty folder and into no other, and it says so when it could not finish.
//
// The public copy of the base is this script's own home: npm brings it from GitHub into a folder of npm's. From there it pulls the base
// into the app with the same script an app keeps for its updates, puts the files of ./app beside it, and installs.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pull } from "../tools/base/pull.mjs";
import { giveSecret } from "./app/tools/secret.mjs";

const HERE = import.meta.dirname;
const HOME = path.resolve(HERE, "..");
const PUBLIC = "https://github.com/nkaustin83/wxbase.git";
const LINE = "npx -y github:nkaustin83/wxbase";
const VERSION = JSON.parse(fs.readFileSync(path.join(HERE, "package.json"), "utf8")).version;
const FULL = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
/** What stops it before anything is made, in words a person reads. */
class Stop extends Error {}

const readOr = (f) => {
  try {
    return fs.readFileSync(f, "utf8");
  } catch {
    return "";
  }
};

// ---------- What the line says ----------

const HELP = `${LINE} my-app

Makes a whole app in the folder my-app, with accounts, and starts it. With no name it is my-app.

  --no-start         make it, and do not start it. With no terminal open, as when an agent runs the line, it never starts by itself
  --no-open          start it, and leave the browser alone
  --at <commit>      the base at one commit of the public copy, and not the one this line brought
  --from <address>   another copy of the base, by its git address`;

export function readLine(args) {
  const o = { name: "", start: undefined, open: true, at: "", from: "", help: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--help" || a === "-h") o.help = true;
    else if (a === "--start") o.start = true;
    else if (a === "--no-start") o.start = false;
    else if (a === "--no-open") o.open = false;
    else if (a === "--at" || a === "--from") {
      o[a.slice(2)] = args[++i] ?? "";
      if (!o[a.slice(2)]) throw new Stop(`${a} needs a word after it. Nothing was made.`);
    } else if (a.startsWith("-")) throw new Stop(`This does not know ${a}. Nothing was made.\n\n${HELP}`);
    else if (o.name) throw new Stop(`Two names were given, ${o.name} and ${a}. For a name with a space, put it in quotes: ${LINE} "${o.name} ${a}". Nothing was made.`);
    else o.name = a;
  }
  return o;
}

const isEmpty = (dir) => !fs.existsSync(dir) || (fs.statSync(dir).isDirectory() && fs.readdirSync(dir).length === 0);

/** The folder to make. A name that was given is kept to. With none it is my-app, or the next one that is free. */
export function folderFor(name, cwd = process.cwd()) {
  if (!name) {
    for (let n = 1; ; n++) {
      const dir = path.join(cwd, n === 1 ? "my-app" : `my-app-${n}`);
      if (isEmpty(dir)) return dir;
    }
  }
  const dir = path.resolve(cwd, name);
  if (!isEmpty(dir)) throw new Stop(`${dir} has something in it, and this never writes into a folder that does. Give another name: ${LINE} my-second-app`);
  return dir;
}

/** The names an app gets from its folder: as it stands for a person, for npm, and the one word WX keeps things under. */
export function namesFor(dir) {
  const name = path.basename(dir).trim() || "my-app";
  const plain = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[^a-z]+|-+$/g, "");
  const id = plain || "my-app";
  return { name, id, mark: [...name.toUpperCase()].find((c) => /[\p{L}\p{N}]/u.test(c)) ?? "M" };
}

// ---------- Where this script came from ----------

/** A git address as git reads it. GitHub's is always the public one: npm writes down an address that asks for a key. */
function addressOf(said) {
  const bare = said.replace(/^git\+/, "");
  const hub = /github\.com[/:]([^/#]+)\/([^/#]+?)(?:\.git)?(?:[/#]|$)/.exec(bare);
  return hub ? `https://github.com/${hub[1]}/${hub[2]}.git` : bare.split("#")[0];
}

/**
 * The commit these files are from, so the app's lock names the same one. npm and pnpm each write it down beside the folder they put this in.
 * A clone knows it by itself. When nothing says, both are null.
 */
export function cameFrom(home = HOME) {
  const said = JSON.parse(readOr(path.join(home, "..", ".package-lock.json")) || "{}").packages?.[`node_modules/${path.basename(home)}`]?.resolved;
  const commit = /#([0-9a-f]+)$/.exec(said ?? "")?.[1] ?? "";
  if (FULL.test(commit)) return { from: addressOf(said), commit };

  // pnpm keeps each package in a folder of its own, two up, and the lock of all of them beside those.
  const own = path.resolve(home, "../..");
  const lock = readOr(path.join(own, "../lock.yaml"));
  const tar = /codeload\.github\.com\/([^/\s]+)\/([^/\s]+)\/tar\.gz\/([0-9a-f]{40})/.exec(lock);
  if (tar) return { from: `https://github.com/${tar[1]}/${tar[2]}.git`, commit: tar[3] };
  const repo = { commit: /\bcommit:\s*([0-9a-f]{40,64})\b/.exec(lock)?.[1], from: /\brepo:\s*([^\s,}]+)/.exec(lock)?.[1] };
  if (repo.commit && repo.from) return { from: addressOf(repo.from), commit: repo.commit };

  if (fs.existsSync(path.join(home, ".git"))) {
    try {
      return { from: home, commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: home, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim() };
    } catch {
      // No commit yet. It is asked for by its address, as when nothing says.
    }
  }
  return { from: null, commit: null };
}

// ---------- The app's files ----------

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim();

/** npm leaves out a file named .gitignore, or gives it another name. So it travels under one of its own. */
const NAMES = { gitignore: ".gitignore", gitattributes: ".gitattributes" };

/** Puts the app's own files there, writable, with its names in them, written for the package manager that is used. */
export function putFiles(dir, { manager, from }) {
  const { name, id, mark } = namesFor(dir);
  const pnpm = manager === "pnpm";
  const fill = {
    "src/wx/app.ts": (t) => t.replace('"your-app"', JSON.stringify(id)).replace('"Your app"', JSON.stringify(name)).replace('"Y"', JSON.stringify(mark)),
    "package.json": (t) => {
      const pkg = JSON.parse(t);
      pkg.name = id;
      if (pnpm) for (const k of Object.keys(pkg.dependencies)) if (k.startsWith("@wxbase/")) pkg.dependencies[k] = "workspace:*";
      pkg.scripts["update-base"] = pkg.scripts["update-base"].replace(PUBLIC, from === PUBLIC ? from : `"${from}"`);
      return `${JSON.stringify(pkg, null, 2)}\n`;
    },
    "src/app/icon.svg": (t) => t.replace(">Y<", `>${mark}<`),
    "README.md": (t) => t.replaceAll("Your app", name),
  };
  for (const e of fs.readdirSync(path.join(HERE, "app"), { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const at = path.join(e.parentPath, e.name);
    const rel = path.relative(path.join(HERE, "app"), at).split(path.sep).join("/");
    const to = path.join(dir, path.dirname(rel), NAMES[e.name] ?? e.name);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    let bytes = fs.readFileSync(at);
    if (fill[rel]) bytes = Buffer.from(fill[rel](bytes.toString("utf8")));
    if (pnpm && rel.endsWith(".md")) bytes = Buffer.from(bytes.toString("utf8").replace(/\bnpm run /g, "pnpm ").replace(/\bnpm (install|start)\b/g, "pnpm $1"));
    // Written anew, and not copied, so a file that is read only where npm keeps it is the person's own here.
    fs.writeFileSync(to, bytes);
  }
  fs.mkdirSync(path.join(dir, "tools"), { recursive: true });
  fs.writeFileSync(path.join(dir, "tools/pull.mjs"), fs.readFileSync(path.join(HOME, "tools/base/pull.mjs")));
  if (pnpm) fs.writeFileSync(path.join(dir, "pnpm-workspace.yaml"), "# The base's packages are a part of this app.\npackages:\n  - wxbase/packages/*\n\n# Next.js brings sharp for pictures. Its files come ready, and nothing has to be built.\nallowBuilds:\n  sharp: false\n");
  giveSecret(dir);
}

/** Runs a command of the package manager, and keeps what it says for when it fails. */
function runs(command, cwd) {
  return new Promise((done) => {
    // NODE_ENV=production on a computer would leave out what the app is built with.
    const p = spawn(command, { cwd, shell: true, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: "development" } });
    let said = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (b) => (said += b));
    p.on("error", (e) => done({ ok: false, said: e.message }));
    p.on("close", (code) => done({ ok: code === 0, said: said.trim() }));
  });
}

/** Begins git in the app, unless it lies in a repo already. A commit needs a name, and a person who has set none gets no error for it. */
function beginGit(dir) {
  try {
    if (git(dir, "rev-parse", "--is-inside-work-tree") === "true") return;
  } catch {
    // Not in a repo, which is what was asked.
  }
  try {
    git(dir, "init", "-q", "-b", "main");
    git(dir, "add", "-A");
    // No question for a signing key, and none of the person's own hooks: this is the first commit of a new repo.
    git(dir, "-c", "commit.gpgsign=false", "-c", `core.hooksPath=${os.devNull}`, "commit", "-q", "-m", "A new app on the WX base");
  } catch {
    // The files are there all the same.
  }
}

const removeAll = (dir, whole) => {
  for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }) : []) if (e.isFile()) fs.chmodSync(path.join(e.parentPath, e.name), 0o644);
  for (const f of whole ? [dir] : fs.readdirSync(dir).map((f) => path.join(dir, f))) fs.rmSync(f, { recursive: true, force: true });
};

// ---------- The whole of it ----------

export async function main(args, { say = (w) => console.log(w), cwd = process.cwd() } = {}) {
  const o = readLine(args);
  if (o.help) return say(HELP), 0;
  const dir = folderFor(o.name, cwd);
  try {
    execFileSync("git", ["--version"], { stdio: "ignore", windowsHide: true });
  } catch {
    throw new Stop("This needs git, and there is none here. Get it at https://git-scm.com, open a new terminal, and run the same line again. Nothing was made.");
  }
  const was = cameFrom();
  const from = o.from || was.from || PUBLIC;
  const at = o.at || (o.from && o.from !== was.from ? "HEAD" : was.commit) || "HEAD";
  const manager = process.env.npm_config_user_agent?.startsWith("pnpm/") ? "pnpm" : "npm";
  const run = manager === "pnpm" ? "pnpm dev" : "npm run dev";
  const near = path.relative(cwd, dir);
  const go = near ? `cd ${/[^\w./\\-]/.test(near) ? `"${near}"` : near}, then ` : "";

  say(`Making ${path.basename(dir)} in ${dir}`);
  const fresh = !fs.existsSync(dir);
  // Until the app's own files are whole, what is there is taken away again, so no half of an app is left.
  const quit = (sign) => {
    removeAll(dir, fresh);
    console.log("\nStopped. Nothing was left behind.");
    process.exit(sign === "SIGINT" ? 130 : 143);
  };
  process.on("SIGINT", quit).on("SIGTERM", quit);
  try {
    fs.mkdirSync(dir, { recursive: true });
    const r = pull({ into: dir, from, at, manager });
    // With no word of its commit, this script may be older than the base it just brought. The two are made for each other.
    if (r.release && r.release !== VERSION && !o.at && !o.from) throw new Stop(`This script is from release ${VERSION}, and the newest base is ${r.release}. Run the line again with npx, which brings both from one commit.`);
    putFiles(dir, { manager, from });
  } catch (e) {
    removeAll(dir, fresh);
    throw new Stop(`${e.message}\nNothing was left behind.`);
  } finally {
    process.off("SIGINT", quit).off("SIGTERM", quit);
  }

  say("Getting what it needs. It can take a minute or two");
  const half = `The app is in ${dir}, and its packages are not all there. To go on: ${go}${manager} install, then ${run}`;
  const stop = () => {
    console.log(`\nStopped. ${half}`);
    process.exit(130);
  };
  process.on("SIGINT", stop);
  const got = await runs(manager === "pnpm" ? "pnpm install --reporter=append-only" : "npm install --no-audit --no-fund --prefer-offline --include=dev", dir);
  process.off("SIGINT", stop);
  if (!got.ok) throw new Stop(`${got.said}\n\n${manager} could not bring the packages. What it said is above. ${half}`);
  beginGit(dir);

  // Where nobody sits at the terminal, as when an agent runs the line, a program that never ends would hold it.
  if (!(o.start ?? (process.stdout.isTTY && !process.env.CI))) return say(`Done. To start it: ${go}${run}`), 0;
  say("Done. Starting it");
  const env = { ...process.env, WXBASE_FIRST: `To stop it, press Ctrl and C. To start it again: ${go}${run}` };
  return new Promise((done) => {
    const p = spawn(process.execPath, ["tools/dev.mjs", ...(o.open ? [] : ["--no-open"])], { cwd: dir, env, stdio: "inherit" });
    for (const sign of ["SIGINT", "SIGTERM"]) process.on(sign, () => p.kill(sign));
    p.on("exit", (code) => done(code ?? 0));
  });
}
