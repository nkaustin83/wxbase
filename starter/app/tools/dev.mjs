// npm run dev: starts the app on this computer, and opens the browser once the page answers.
//   npm run dev -- --no-open      leaves the browser alone. So does BROWSER=none
//   npm run dev -- --port 4000    another port. Without it, the first free one from 3000 on
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import { createRequire } from "node:module";
import path from "node:path";
import { giveSecret } from "./secret.mjs";

const app = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const opens = !args.includes("--no-open") && process.env.BROWSER !== "none" && !process.env.CI;
const asked = args.includes("--port") ? Number(args[args.indexOf("--port") + 1]) || 0 : 0;

const taken = (port, host) =>
  new Promise((done) => {
    const s = net.connect({ port, host });
    const end = (is) => (s.destroy(), done(is));
    s.once("connect", () => end(true)).once("error", () => end(false)).setTimeout(1000, () => end(false));
  });
/** Another program may hold the port on either of this computer's two addresses. */
const free = async (port) => !(await Promise.all([taken(port, "127.0.0.1"), taken(port, "::1")])).includes(true);

/** Opens the address in the person's own browser. Where there is none, as on a server, nothing happens. */
function open(address) {
  const [by, ...how] = process.platform === "win32" ? ["rundll32.exe", "url.dll,FileProtocolHandler", address] : [process.platform === "darwin" ? "open" : "xdg-open", address];
  spawn(by, how, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

giveSecret(app);
const keys = fs.existsSync(path.join(app, ".env.local")) ? fs.readFileSync(path.join(app, ".env.local"), "utf8") : "";
let port = asked || 3000;
while (!asked && port < 3100 && !(await free(port))) port += 1;
const address = process.env.BETTER_AUTH_URL || `http://localhost:${port}`;
// Node says at each start that its own SQLite is new. It would stand between the links that are printed here.
const quiet = [process.env.NODE_OPTIONS, "--disable-warning=ExperimentalWarning"].filter(Boolean).join(" ");
const env = { ...process.env, NODE_OPTIONS: quiet, BETTER_AUTH_URL: address, NEXT_TELEMETRY_DISABLED: "1", ...(process.stdout.isTTY ? { FORCE_COLOR: "1" } : {}) };

// Only for this computer, by the name localhost. So no other device reaches an app in the making, and Windows has nothing to ask about.
const next = spawn(process.execPath, [createRequire(import.meta.url).resolve("next/dist/bin/next"), "dev", "--port", String(port), "--hostname", "localhost"], { cwd: app, env, stdio: ["inherit", "pipe", "pipe"] });

// What it says while it starts is held back, and shown if it does not start. After that everything comes through.
let held = [];
for (const [from, to] of [
  [next.stdout, process.stdout],
  [next.stderr, process.stderr],
])
  from.on("data", (b) => (held ? held.push([to, b]) : to.write(b)));
const show = () => {
  for (const [to, b] of held ?? []) to.write(b);
  held = null;
};
next.on("exit", (code) => {
  show();
  process.exit(code ?? 1);
});
// Ctrl and C goes to both. This one waits for the other, so nothing is left running.
for (const sign of ["SIGINT", "SIGTERM"]) process.on(sign, () => next.kill(sign));

const answers = async () => {
  try {
    return (await fetch(address, { signal: AbortSignal.timeout(60_000) })).status;
  } catch {
    return 0;
  }
};
let status = 0;
while (!status && next.exitCode === null) {
  await new Promise((r) => setTimeout(r, 150));
  status = await answers();
}
if (status) {
  if (status < 500) held = null;
  else show();
  console.log(`It runs at ${address}${opens ? ", and your browser opens there" : ""}.`);
  console.log(process.env.WXBASE_FIRST ?? "To stop it, press Ctrl and C.");
  if (port !== 3000 && !asked && /^(GITHUB|GOOGLE)_CLIENT_ID=\S/m.test(keys)) console.log("Another program has port 3000. GitHub and Google still come back to the port you gave them, so stop that program first to sign in with one.");
  if (opens) open(address);
  // While the person types, what they press next is made ready. Else the first press waits some seconds for it.
  for (const next of ["/api/auth/ok", "/api/wx"]) void fetch(address + next).catch(() => {});
}
