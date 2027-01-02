// The secret that signs who is signed in. `node tools/secret.mjs` prints a new one, for the web.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const fresh = () => crypto.randomBytes(32).toString("base64url");

const KEYS = (secret) => `# This app's own keys. Git leaves this file out. Never share it.

# It signs who is signed in. This one is for this computer only. For the web make a new one: node tools/secret.mjs
BETTER_AUTH_SECRET=${secret}

# GitHub and Google. Each shows on the sign-in page once both of its keys are here. README.md says where to get them.
# GITHUB_CLIENT_ID=
# GITHUB_CLIENT_SECRET=
# GOOGLE_CLIENT_ID=
# GOOGLE_CLIENT_SECRET=

# Mail, through resend.com. Until both are here no mail is sent, and each link is printed in the terminal.
# RESEND_API_KEY=
# MAIL_FROM=
`;

/** Gives the app in this folder a secret of its own, when it has none. A copy from git has none, since git leaves it out. */
export function giveSecret(app) {
  const at = path.join(app, ".env.local");
  const has = fs.existsSync(at) ? fs.readFileSync(at, "utf8") : null;
  if (process.env.BETTER_AUTH_SECRET || /^\s*BETTER_AUTH_SECRET\s*=\s*\S/m.test(has ?? "")) return;
  const secret = `local-${fresh()}`;
  // Only the person who made the app may read it, where the system knows such a thing.
  fs.writeFileSync(at, has === null ? KEYS(secret) : `${has.replace(/\n*$/, "\n")}BETTER_AUTH_SECRET=${secret}\n`, { mode: 0o600 });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(fresh());
