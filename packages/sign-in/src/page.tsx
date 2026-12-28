"use client";
// The page in a person's own browser that asks for a yes, so the tab in the desktop window can be signed in as them. The app gives it
// an address to live at, and `desktopSignIn` on its server answers it. It wears the look the app's page has.
import { Button, Card } from "@wxbase/ui";
import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import type { Asked } from "./index";
import { numberOf, readTry, SAYS, searchOf } from "./try";

export type DesktopSignInPageProps = {
  /** better-auth's own address in this app. Left out, it is `/api/auth`. */
  auth?: string;
  /** The `path` you gave `desktopSignIn`, if you gave it one. */
  path?: string;
};

type Ways = Extract<Asked, { account: null }>;
/** `about` is which part of the page a fault belongs to, so it is said there. */
type Now = { is: "reading" } | { is: "going" } | { is: "no"; why: string } | { is: "asks"; app: string; account: string; token: string } | { is: "signed out"; at: Ways; why: string; about: "ways" | "password" };

/** A maker of sign-ins is named by the app's own list. One that has only an id gets a big first letter. */
const nameOf = ({ id, name }: { id: string; name: string }) => (name === id ? id.charAt(0).toUpperCase() + id.slice(1) : name);

type Heard<T> = { status: number; said: T | null };
async function post<T>(to: string, body: unknown): Promise<Heard<T>> {
  try {
    const r = await fetch(to, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, said: (await r.json().catch(() => null)) as T | null };
  } catch {
    return { status: 0, said: null };
  }
}

const box = "w-full rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm font-normal text-text max-desk:min-h-[var(--wx-press-area)]";

export function DesktopSignInPage({ auth = "/api/auth", path = "/desktop-sign-in" }: DesktopSignInPageProps) {
  const [now, setNow] = useState<Now>({ is: "reading" });
  const [busy, setBusy] = useState(false);
  const begun = useRef(false);

  /** Leaves for GitHub, Google or another maker, and comes back to this address with the same four fields. */
  const leave = useCallback(
    async (at: Ways, id: string) => {
      const t = readTry(location.search);
      if (!t) return;
      setBusy(true);
      const back = location.pathname + searchOf(t);
      // The way that was named goes from the address first, so the browser's Back button does not start the trip again.
      history.replaceState(null, "", back);
      const { said } = await post<{ url?: string }>(`${auth}/sign-in/social`, { provider: id, callbackURL: back, errorCallbackURL: back });
      if (said?.url) return location.assign(said.url);
      setBusy(false);
      const way = at.ways.find((w) => w.id === id);
      setNow({ is: "signed out", at, about: "ways", why: `${way ? nameOf(way) : "That"} did not open. Try again, or sign in another way.` });
    },
    [auth],
  );

  const look = useCallback(async () => {
    const { said } = await post<Asked>(`${auth}${path}/ask`, { search: location.search });
    // A press that came while it looked stands.
    const show = (next: Now) => setNow((was) => (was.is === "going" ? was : next));
    if (!said?.ok) return show({ is: "no", why: said?.why ?? SAYS.notAnswered });
    if (said.account !== null) return show({ is: "asks", app: said.app, account: said.account, token: said.token });
    const q = new URLSearchParams(location.search);
    const named = said.ways.find((w) => w.id === q.get("with"));
    // The person pressed this way in the window already, so it starts by itself. It is one press less.
    if (named) return leave(said, named.id);
    show({ is: "signed out", at: said, about: "ways", why: q.has("error") ? "You were not signed in there. Try again, or sign in another way." : "" });
  }, [auth, path, leave]);

  useEffect(() => {
    // Inside another site's page a press could be stolen, so nothing is asked there.
    if (begun.current || window !== window.top) return;
    begun.current = true;
    void look();
  }, [look]);

  // A person may sign in to the app in another tab, in a way this page does not have, or as somebody else. It looks again when they
  // come back.
  const waits = now.is === "signed out" || now.is === "asks";
  useEffect(() => {
    if (!waits) return;
    const back = () => void (document.visibilityState === "visible" && look());
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [waits, look]);

  const say = async (token: string, word: "yes" | "no") => {
    setNow({ is: "going" });
    const { said } = await post<{ ok: true; to: string } | { ok: false; why: string }>(`${auth}${path}/answer`, { token, say: word });
    // The whole tab goes to this computer. A call in the background would be refused, or would ask the person for leave.
    if (said?.ok) location.replace(said.to);
    else setNow({ is: "no", why: said?.why ?? SAYS.notAnswered });
  };

  const withPassword = async (at: Ways, email: string, password: string) => {
    setBusy(true);
    const { status, said } = await post<{ twoFactorRedirect?: boolean }>(`${auth}/sign-in/email`, { email, password });
    setBusy(false);
    if (status === 200 && !said?.twoFactorRedirect) return look();
    const why =
      status === 401 ? "That email and password do not match." : status === 429 ? "Too many tries. Wait a minute, then try again." : status === 200 || status === 403 ? `This account needs one more step. Sign in to ${at.app} in another tab, then come back here.` : SAYS.notAnswered;
    setNow({ is: "signed out", at, about: "password", why });
  };

  if (now.is === "reading" || now.is === "going") return <Frame title={now.is === "going" ? "Going back to WX." : "One moment."} />;
  if (now.is === "no")
    return (
      <Frame title="You were not signed in">
        <p className="m-0">{now.why}</p>
      </Frame>
    );
  if (now.is === "signed out")
    return (
      <Frame title={`Sign in to ${now.at.app}`}>
        <p className="m-0 text-text-2">First here. Then you say yes to WX.</p>
        {now.about === "ways" ? <Fault why={now.why} /> : null}
        <div className="grid gap-2">
          {now.at.ways.map((w) => (
            <Button key={w.id} disabled={busy} onClick={() => void leave(now.at, w.id)}>
              Sign in with {nameOf(w)}
            </Button>
          ))}
        </div>
        {now.at.password ? <Password busy={busy} why={now.about === "password" ? now.why : ""} under={now.at.ways.length > 0} onSend={(email, password) => void withPassword(now.at, email, password)} /> : null}
        <Elsewhere ask="Another way?" app={now.at.app} />
      </Frame>
    );
  const t = readTry(location.search);
  return (
    <Frame title={`Let WX sign in to ${now.app}?`}>
      <p className="m-0">
        WX on this computer asks to sign in as <b className="font-label">{now.account}</b>.
      </p>
      <p className="m-0">Say yes only if you just pressed sign in, in WX.</p>
      <p className="m-0 text-sm text-text-2">
        WX shows this number too: <span className="font-num text-text whitespace-nowrap">{t ? numberOf(t.challenge) : ""}</span>
      </p>
      {/* No button has the focus. Another program can open this page at any moment, and an Enter meant for something else is no yes. */}
      <div className="flex flex-wrap gap-2">
        <Button tone="primary" onClick={() => void say(now.token, "yes")}>
          Yes, sign me in
        </Button>
        <Button onClick={() => void say(now.token, "no")}>No</Button>
      </div>
      <Elsewhere ask="Not you?" app={now.app} />
    </Frame>
  );
}

function Frame({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main data-desktop-sign-in="" className="grid min-h-dvh place-items-center bg-bg p-4 text-md text-text">
      <Card className="w-full max-w-[var(--wx-pane-width)]">
        <div className="grid gap-3 py-1">
          <div role="status">
            <h1 className={children ? "m-0 font-display text-xl font-label" : "m-0 text-md font-normal"}>{title}</h1>
          </div>
          {children}
        </div>
      </Card>
    </main>
  );
}

function Fault({ why }: { why: string }) {
  return why ? (
    <p role="alert" className="m-0 text-attn">
      {why}
    </p>
  ) : null;
}

/** The app has more ways to sign in than this page, and other accounts. It opens beside this page, which looks again after. */
function Elsewhere({ ask, app }: { ask: string; app: string }) {
  return (
    <p className="m-0 text-sm text-text-2">
      {ask}{" "}
      <a href="/" target="_blank" rel="noopener" className="wx-btn relative text-text underline max-desk:before:absolute max-desk:before:inset-x-0 max-desk:before:-inset-y-2">
        Open {app} in another tab
      </a>
      , sign in there, and come back.
    </p>
  );
}

function Password({ busy, why, under, onSend }: { busy: boolean; why: string; under: boolean; onSend: (email: string, password: string) => void }) {
  const id = useId();
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    onSend(String(d.get("email")), String(d.get("password")));
  };
  return (
    <form onSubmit={send} className={under ? "grid gap-3 border-t border-border pt-3" : "grid gap-3"}>
      <Fault why={why} />
      {(
        [
          ["email", "Email", "username"],
          ["password", "Password", "current-password"],
        ] as const
      ).map(([name, label, fills]) => (
        <div key={name} className="grid gap-1">
          <label htmlFor={`${id}-${name}`} className="text-xs font-label text-text-2">
            {label}
          </label>
          <input id={`${id}-${name}`} name={name} type={name} autoComplete={fills} required className={box} />
        </div>
      ))}
      <Button type="submit" tone="primary" disabled={busy}>
        Sign in
      </Button>
    </form>
  );
}
