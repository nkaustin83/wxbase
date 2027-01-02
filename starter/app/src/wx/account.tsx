"use client";
// Who is signed in, and the way out. The rail's foot shows both, and the name opens the page below, in Settings.
import { Button } from "@wxbase/ui";
import { useState } from "react";
import { authClient, inWords, signOut } from "./sign-in-client";

export type AccountProps = { me: { id: string; name: string; email: string; confirmed: boolean }; /** Whether this app can send mail. */ mails: boolean };

const quiet = "wx-btn min-w-0 rounded-sm px-2 py-1 text-sm text-rail-text hover:bg-rail-border max-desk:min-h-[var(--wx-press-area)]";

export function Foot({ name, open }: { name: string; open: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <button type="button" onClick={open} aria-label={`${name}. Your account`} className={`${quiet} truncate text-left`}>
        {name}
      </button>
      <button type="button" onClick={() => void signOut()} className={`${quiet} shrink-0`}>
        Sign out
      </button>
    </div>
  );
}

/** Where a link goes: by mail, or with no mail key, to where the app runs. */
export const whereItIs = (mails: boolean, what: string, to: string) => (mails ? `A mail is on its way to ${to}. Open the link in it ${what}.` : `No mail was sent, since this app has no mail key. The link ${what} is in the terminal where the app runs.`);

export function Account({ me, mails }: AccountProps) {
  const [said, setSaid] = useState<{ on: "confirm" | "password"; words: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = async (on: "confirm" | "password") => {
    setBusy(true);
    setSaid(null);
    const { error } = on === "confirm" ? await authClient.sendVerificationEmail({ email: me.email, callbackURL: "/" }) : await authClient.requestPasswordReset({ email: me.email });
    setBusy(false);
    setSaid(error ? { on, words: inWords(error), bad: true } : { on, words: whereItIs(mails, on === "confirm" ? "that confirms it" : "that sets a new password", me.email) });
  };
  const line = (on: "confirm" | "password") =>
    said?.on === on ? (
      <p role={said.bad ? "alert" : "status"} className={`m-0 text-sm ${said.bad ? "text-attn" : "text-text-2"}`}>
        {said.words}
      </p>
    ) : null;
  return (
    <>
      <section className="grid justify-items-start gap-2">
        <h2 className="m-0 text-md font-label">{me.name}</h2>
        <p className="m-0 wrap-anywhere">{me.email}</p>
        {me.confirmed ? (
          <p className="m-0 text-sm text-text-2">This email is confirmed.</p>
        ) : (
          <>
            <p className="m-0 text-sm text-text-2">This email is not confirmed yet.{mails || said?.on === "confirm" ? "" : ` ${whereItIs(mails, "that confirms it", me.email)}`}</p>
            <Button disabled={busy} onClick={() => void ask("confirm")}>
              {mails ? "Send the mail again" : "Print the link again"}
            </Button>
          </>
        )}
        {line("confirm")}
      </section>
      <section className="grid justify-items-start gap-2 border-t border-border pt-4">
        <h2 className="m-0 text-md font-label">Password</h2>
        <Button disabled={busy} onClick={() => void ask("password")}>
          Set a new password
        </Button>
        {line("password")}
      </section>
      <section className="grid justify-items-start gap-2 border-t border-border pt-4">
        <Button onClick={() => void signOut()}>Sign out</Button>
      </section>
    </>
  );
}
