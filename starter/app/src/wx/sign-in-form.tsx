"use client";
// One page to make an account and to sign in. It asks for the name too when the account is new.
import { hostHere, signInWithBrowser } from "@wxbase/seam";
import { Button, Card } from "@wxbase/ui";
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { whereItIs } from "./account";
import { app } from "./app";
import { authClient, type Failed, inWords } from "./sign-in-client";

export type Way = "up" | "in";
/**
 * The second: an account with that email is here, made with a password, and nobody confirmed the address. Someone else may have made it. So GitHub
 * and Google are not joined to it until its owner confirms, and trying again would not help.
 */
const CAME_BACK = {
  failed: "You were not signed in there. Try again, or sign in another way.",
  unconfirmed: "That email has an account here, and its address is not confirmed yet. Sign in with your password, and confirm it under your name. After that this way works too.",
  link: "That link is too old, or was used already. Sign in with your password to get a new one.",
};
type Props = {
  way: Way;
  /** GitHub and Google, each only when the app has its keys. */
  makers: readonly { id: string; name: string }[];
  mails: boolean;
  /** Whether what is typed here stays on this computer. */
  staysHere: boolean;
  /** What a sign-in somewhere else came back with, when it did not work. */
  failed: keyof typeof CAME_BACK | null;
  /** Whether they come from setting a new password. */
  changed: boolean;
};

const box = "w-full rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm font-normal text-text max-desk:min-h-[var(--wx-press-area)]";

export function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-4 text-md text-text">
      <Card className="w-full max-w-[var(--wx-pane-width)]">
        <div className="grid gap-3 py-1">
          <h1 className="m-0 font-display text-xl font-label">{title}</h1>
          {children}
        </div>
      </Card>
    </main>
  );
}

export function Field({ label, more, wrong, ...input }: { label: string; more?: string | undefined; wrong?: string | undefined } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-label text-text-2">
        {label}
      </label>
      {/* A password manager marks these boxes before the page is ready. Without the second word here, Next.js shows that as an error while you build. */}
      <input id={id} suppressHydrationWarning aria-describedby={wrong || more ? `${id}-more` : undefined} aria-invalid={wrong ? true : undefined} className={box} {...input} />
      {wrong ? (
        <p id={`${id}-more`} role="alert" className="m-0 text-xs text-attn">
          {wrong}
        </p>
      ) : more ? (
        <p id={`${id}-more`} className="m-0 text-xs text-text-2">
          {more}
        </p>
      ) : null}
    </div>
  );
}

type Wrong = { field: "name" | "email" | "password" | "form"; says: string };
const fieldOf = (e: Failed): Wrong["field"] => (/EMAIL$|ALREADY_EXISTS/.test(e.code ?? "") ? "email" : e.code?.startsWith("PASSWORD") ? "password" : "form");

export function SignInForm({ way, makers, mails, staysHere, failed, changed }: Props) {
  const up = way === "up";
  const at = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<Wrong | null>(failed ? { field: "form", says: CAME_BACK[failed] } : null);
  const [told, setTold] = useState(changed ? "Your password is changed. Sign in with the new one." : "");

  // While a person types, the browser brings the workspace, so it is there when they are in.
  useEffect(() => void import("./workspace").catch(() => undefined), []);

  const stop = (w: Wrong) => {
    setWrong(w);
    setBusy(false);
    at.current?.querySelector<HTMLInputElement>(`[name="${w.field === "form" ? "password" : w.field}"]`)?.focus();
  };

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const [name, email, password] = ["name", "email", "password"].map((k) => String(d.get(k) ?? "")) as [string, string, string];
    if (up && !name.trim()) return stop({ field: "name", says: "Say what to call you." });
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return stop({ field: "email", says: "That is not a whole email address." });
    if (up ? password.length < 8 : !password) return stop({ field: "password", says: up ? "Use 8 characters or more." : "Type your password." });
    setBusy(true);
    setWrong(null);
    setTold("");
    const { data, error } = up ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password, callbackURL: "/" }) : await authClient.signIn.email({ email: email.trim(), password, callbackURL: "/" });
    if (error?.code === "EMAIL_NOT_VERIFIED" || (!error && up && !data?.token)) {
      setBusy(false);
      return setTold(whereItIs(mails, "to confirm the address, and you are in", email.trim()));
    }
    if (error) return stop({ field: fieldOf(error), says: inWords(error) });
    location.assign("/");
  };

  /** GitHub or Google. In the WX desktop window the person's own browser does it, and brings them back signed in. */
  const withMaker = async (id: string) => {
    setBusy(true);
    setWrong(null);
    if (hostHere()) {
      const r = await signInWithBrowser(`/desktop-sign-in?with=${id}`, { trade: "/api/auth/desktop-sign-in/trade", opened: () => setTold("Finish in your browser.") });
      if (r?.ok) return location.assign("/");
      setTold("");
      setBusy(false);
      if (r) setWrong({ field: "form", says: r.why });
      return;
    }
    const { error } = await authClient.signIn.social({ provider: id, callbackURL: "/", errorCallbackURL: "/sign-in?way=in&failed" });
    if (error) {
      setBusy(false);
      setWrong({ field: "form", says: inWords(error) });
    }
  };
  const says = (f: Wrong["field"]) => (wrong?.field === f ? wrong.says : undefined);

  return (
    <Frame title={up ? "Make your account" : `Sign in to ${app.name}`}>
      {up && staysHere ? <p className="m-0 text-sm text-text-2">It stays on this computer, in {app.name}. Nothing you type is sent anywhere.</p> : null}
      {makers.length ? (
        <div className="grid gap-2 border-b border-border pb-3">
          {makers.map((m) => (
            <Button key={m.id} disabled={busy} onClick={() => void withMaker(m.id)}>
              {up ? "Go on" : "Sign in"} with {m.name}
            </Button>
          ))}
        </div>
      ) : null}
      <form ref={at} noValidate onSubmit={(e) => void send(e)} className="grid gap-3">
        {says("form") ? (
          <p role="alert" className="m-0 text-sm text-attn">
            {says("form")}
          </p>
        ) : null}
        {up ? <Field label="Your name" name="name" autoComplete="name" wrong={says("name")} /> : null}
        <Field label="Email" name="email" type="email" autoComplete="username" wrong={says("email")} />
        <Field label={up ? "A password" : "Password"} name="password" type="password" autoComplete={up ? "new-password" : "current-password"} more={up ? "8 characters or more." : undefined} wrong={says("password")} />
        {told ? (
          <p role="status" className="m-0 text-sm">
            {told}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" tone="primary" disabled={busy}>
            {up ? "Create my account" : "Sign in"}
          </Button>
          <a href={up ? "/sign-in?way=in" : "/sign-in?way=up"} className="wx-btn rounded-sm px-3 py-1 text-sm text-text-2 hover:text-text">
            {up ? "I have one. Sign in" : "Make an account"}
          </a>
        </div>
      </form>
      {up ? null : (
        <a href="/new-password" className="wx-btn w-fit rounded-sm text-sm text-text-2 underline hover:text-text">
          I forgot my password
        </a>
      )}
    </Frame>
  );
}
