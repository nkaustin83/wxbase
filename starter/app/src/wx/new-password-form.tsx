"use client";
// A new password. Without a token in the address the page asks for the email, and with one it takes the new password. A link that no longer
// works comes here with no token, so the page says so and asks for the email again.
import { Button } from "@wxbase/ui";
import { type FormEvent, useState } from "react";
import { whereItIs } from "./account";
import { authClient, inWords } from "./sign-in-client";
import { Field, Frame } from "./sign-in-form";

const OLD = inWords({ code: "INVALID_TOKEN" });

export function NewPasswordForm({ token: given, old, mails }: { token: string | null; old: boolean; mails: boolean }) {
  const [token, setToken] = useState(given);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(old ? OLD : "");
  const [told, setTold] = useState("");
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const typed = String(d.get(token ? "password" : "email") ?? "").trim();
    if (token ? typed.length < 8 : !/^\S+@\S+\.\S+$/.test(typed)) return setWrong(token ? "Use 8 characters or more." : "That is not a whole email address.");
    setBusy(true);
    setWrong("");
    setTold("");
    const { error } = token ? await authClient.resetPassword({ newPassword: String(d.get("password")), token }) : await authClient.requestPasswordReset({ email: typed });
    setBusy(false);
    if (error) {
      // It was used in another tab meanwhile. The page asks for the email, so there is a way on.
      if (error.code === "INVALID_TOKEN") setToken(null);
      return setWrong(inWords(error));
    }
    if (token) return location.assign("/sign-in?way=in&changed");
    // The same words whether the account is there or not, so nobody can learn who has one.
    setTold(`If ${typed} has an account here: ${whereItIs(mails, "to set a new password", typed)}`);
  };
  return (
    <Frame title="Set a new password">
      <form noValidate onSubmit={(e) => void send(e)} className="grid gap-3">
        {token ? <Field key="password" label="A new password" name="password" type="password" autoComplete="new-password" more="8 characters or more. Every place you are signed in is signed out." wrong={wrong} /> : <Field key="email" label="Email" name="email" type="email" autoComplete="username" wrong={wrong} />}
        {told ? (
          <p role="status" className="m-0 text-sm">
            {told}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" tone="primary" disabled={busy}>
            {token ? "Set it" : mails ? "Send me a link" : "Make me a link"}
          </Button>
          <a href="/sign-in?way=in" className="wx-btn rounded-sm px-3 py-1 text-sm text-text-2 hover:text-text">
            Sign in
          </a>
        </div>
      </form>
    </Frame>
  );
}
