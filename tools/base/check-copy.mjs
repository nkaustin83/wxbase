#!/usr/bin/env node
// The check that rides with the base's copy in an app, as wxbase/check.mjs. Step 1.33.
// Nate's pick 22, Dec 7: "A read-only copy pulled by one script, with a lock. A check fails on a hand edit."
//
// It hashes every file in the copy and compares it with wxbase.lock.json. A changed file, an added file, or a
// missing one fails it. It needs nothing but Node, so an app can run it before it installs anything:
//   node wxbase/check.mjs
// The pull script imports the same code, so the app's check and the pull's own never differ.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  // In an app this file is wxbase/check.mjs, so the copy is the folder it sits in. A path can be given too.
  const dir = path.resolve(process.argv[2] ?? path.dirname(fileURLToPath(import.meta.url)));
  const r = verify(dir);
  for (const line of describe(dir, r)) (r.ok ? console.log : console.error)(line);
  process.exit(r.ok ? 0 : 1);
}
