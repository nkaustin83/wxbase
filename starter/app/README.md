# Your app

An app on the [WX base](https://github.com/nkaustin83/wxbase), with accounts. Next.js draws it, better-auth keeps the accounts, and the database is one file in `data/`. All of it is yours to change, but for the folder `wxbase`.

## Run it

```
npm run dev
```

It opens your browser at `http://localhost:3000`, or at the next free port. Only this computer can reach it. To stop it, press Ctrl and C.

Make an account with a name, an email and a password, and you are in. No mail is sent. The link that would be in it is printed in the terminal.

To start from nothing, stop the app and delete the folder `data`.

## Where things are

| File | What it is |
| --- | --- |
| `src/wx/app.ts` | The app's name, and its letter |
| `src/wx/workspace.tsx` | The places in the rail, and everything the page is given |
| `src/wx/names.ts` | What can be done here, and the form that asks for a new job |
| `src/server/jobs.ts` | The made-up jobs, and the engine that answers the page. Put your own here |
| `src/app/api/wx/route.ts` | The one address the page asks. It sees who is signed in, and answers only that person's |
| `src/server/auth.ts` | Accounts and sign-ins |
| `src/server/db.ts` | The database and its tables |
| `src/server/mail.ts` | The mail with a link in it |
| `src/wx/sign-in-form.tsx` | The page to make an account and to sign in |
| `.env.local` | Your keys. Git leaves it out |
| `wxbase/` | The base. Never edit it: `npm run check` fails when it is changed |

A new person starts with three example jobs. For an empty page, change `START_WITH` in `src/server/jobs.ts`.

What the page does with your words, and how to add lists, steps and more: [wxbase/packages/shell/start/README.md](wxbase/packages/shell/start/README.md), from "Swap in your own".

## Add GitHub and Google

Each button shows once both of its keys are in `.env.local`. Start the app again after you add them.

**GitHub.** Go to [github.com/settings/developers](https://github.com/settings/developers), New OAuth app. The homepage is `http://localhost:3000`, and the callback is exactly:

```
http://localhost:3000/api/auth/callback/github
```

Put its id and a new secret in `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

**Google.** Go to [console.cloud.google.com/auth/clients](https://console.cloud.google.com/auth/clients), Create client, Web application. The authorized redirect is exactly:

```
http://localhost:3000/api/auth/callback/google
```

Put its id and its secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

If the app runs at another port, both addresses change with it. To keep one port, run `npm run dev -- --port 3000`. Both work in the WX desktop window too.

## Give it an agent

The ask box says that there is no agent yet. To add one, give `AppMount` in `src/wx/workspace.tsx` two more things: `plug`, which answers, and `agent`, its name. `thinkingPort` makes a plug from one function that takes an ask and gives back words or an action:

```tsx
const [plug] = useState(() => thinkingPort(seam, async (ask) => ({ says: await yourAgent(ask.words) }), { plug: "mine", generated: true, unread: "I did not understand that." }));
```

`thinkingPort` is in `@wxbase/seam`. Call your model from your own server, never from the page, so its key stays with you.

A coding agent that works on this app reads `AGENTS.md` first.

## Update the base

```
npm run update-base
npm install
npm run check
```

It brings the newest base, and prints what changed for your app, release by release. Read that before you go on.

## Before it goes on the web

`npm run build` and `npm start` run it as a host does. It does not start until these are set, and it says which one is missing:

1. **Its own address.** `BETTER_AUTH_URL`, like `https://app.example.com`. Sign-ins are taken from there and from nowhere else.
2. **A new secret.** `node tools/secret.mjs` prints one for `BETTER_AUTH_SECRET`. The one in `.env.local` is for this computer, and is refused.
3. **A database that stays.** For one server of your own, `DATABASE_FILE` names a file on a disk that stays. A host that starts your app anew, or on more than one server, needs a database server. See below.
4. **A mail key.** `RESEND_API_KEY` and `MAIL_FROM`, from [resend.com](https://resend.com). Then a new person confirms their address before they are let in. For another service, change `src/server/mail.ts`.

And three things it can't see for itself:

- **Tries are counted in the database,** so the limit holds over more than one server once they share one. It goes by the address your host says a caller has. A server with no host in front of it needs one, since a caller could write any address there.
- **GitHub and Google need the new address too.** Add `https://app.example.com/api/auth/callback/github`, and the same with `google`.
- **Keep a copy of the database.** Nobody else does.

**A database server.** Run `npm install pg` and `npm install -D @types/pg`. In `src/server/db.ts`, take out every import, and put these in place of them and of `KIND`, `onThisComputer`, `missing` and `open`:

```ts
import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";

export const KIND = "postgres";
export const onThisComputer = false;
export const missing = (): string | null => (process.env.DATABASE_URL ? null : "DATABASE_URL is not set. It is the address of your Postgres database.");

function open() {
  return new Kysely<Tables>({ dialect: new PostgresDialect({ pool: new Pool({ connectionString: process.env.DATABASE_URL }) }) });
}
```

Nothing else changes. Put its address in `DATABASE_URL`, in `.env.local` and on the host. The tables are made when the app starts, and what is in `data/` does not move by itself.
