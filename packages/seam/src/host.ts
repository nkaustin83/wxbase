// Release 0.11.0, row A10: the page's half of the desktop window. A person's own Claude Code or Codex plan answers the ask box, inside
// the window, and the app changes nothing for it. In a browser there is no window, and the app keeps the agent it has.
//
// The window sends one ask at a time for each app, and it sends none that no person pressed for. So an ask is said to it the moment it
// is made, and waits its turn there. The page's own line, thinkingPort, then takes the answers in the same order.
import { type AgentPort, type Asking, FromHost, type HostEnd, type HostShow, type HostWho, type OpenAsk, PortAsk, type PortTurn, type WxHost } from "@wxbase/contracts";
import { newTurn, seamPort, type Think, thinkingPort } from "./port";
import type { Reader, Seam } from "./seam";

/** The window this page is in, or null in a browser. */
export function hostHere(at: object = globalThis): WxHost | null {
  const host = (at as { wxHost?: WxHost }).wxHost;
  return host && host.v >= 1 ? host : null;
}

/** An agent port in the window. `who` answers here now, and `watch` tells when that changes. `choose` opens the window's own menu. */
export type HostPort = AgentPort & { who(): HostWho; choose(): void };

/** The most one ask shows, by count, by name and in all. What does not fit is left out, and says so. The window refuses more than this. */
const MOST = { shows: 20, name: 200, letters: 190_000 };
export function fitShows(shows: readonly HostShow[], words: string): HostShow[] {
  let left = MOST.letters - words.length;
  return shows.slice(0, MOST.shows).map(({ name, text }) => {
    const n = name.slice(0, MOST.name);
    const room = Math.max(0, left - n.length);
    const t = text.length > room ? `${text.slice(0, room)}\n(The rest did not fit.)` : text;
    left -= n.length + t.length;
    return { name: n, text: t };
  });
}

/** How long the page waits on the window for things it answers at once. */
const SOON_MS = 5000;
const within = <T>(p: Promise<T>, ms: number): Promise<T | null> => {
  let t: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<null>((r) => (t = setTimeout(() => r(null), ms)))]).finally(() => clearTimeout(t));
};

const NOT_HEARD = "WX did not take that. Try again. Nothing was sent.";
const NO_WORDS = "It answered with no words.";

/** One turn on a person's plan, as the page hears it. */
type Talk = { words: string; stopped: boolean; behind: boolean; over: HostEnd | null; first: Promise<void>; end: Promise<HostEnd>; hear: (piece: { at: number; piece: string } | HostEnd) => void; grew: (() => void) | null };

/**
 * The dock's port, in the window. `own` is the app's own agent. `read` is the app's own reader, which takes a named action, with no
 * model and on nobody's plan. `shows` gives the words of what an ask shows, called as the ask is made.
 */
export function hostPort(seam: Seam, own: AgentPort, host: WxHost, how: { read: Reader; unread: string; shows: (ask: PortAsk) => Promise<HostShow[]> }): HostPort {
  let who: HostWho | undefined;
  const heard = new Set<() => void>();
  const talks = new Map<string, Talk>();
  let known: () => void = () => undefined;
  const whoKnown = new Promise<void>((r) => (known = r));

  const begin = (turn: string): Talk => {
    let started: () => void = () => undefined;
    let ends: (e: HostEnd) => void = () => undefined;
    const t: Talk = {
      words: "",
      stopped: false,
      behind: false,
      over: null,
      first: new Promise((r) => (started = r)),
      end: new Promise((r) => (ends = r)),
      grew: null,
      hear(m) {
        if (t.over) return;
        if ("piece" in m) {
          // A piece that is missing is never guessed at. The window is asked for all the words so far, and they come as one piece.
          if (m.at > t.words.length) {
            if (!t.behind) void host.say({ say: "pickUp", turn }).catch(() => undefined);
            t.behind = true;
            return;
          }
          if (m.at === 0) t.behind = false;
          if (m.at + m.piece.length > t.words.length) t.words = t.words.slice(0, m.at) + m.piece;
          started();
          t.grew?.();
          return;
        }
        // Words are still missing: they come with the end again.
        if (t.behind) return;
        t.over = m;
        started();
        ends(m);
      },
    };
    talks.set(turn, t);
    return t;
  };

  let off: (() => void) | null = null;
  const listen = () => {
    off ??= host.hear((said) => {
      // A window newer than this page may say more than it knows.
      const m = FromHost.safeParse(said).data;
      if (!m) return;
      if ("who" in m) {
        who = m.who;
        known();
        for (const f of heard) f();
      } else if ("turn" in m) talks.get(m.turn)?.hear(m);
    });
  };
  listen();

  const think: Think = async (_ask, _signal, live) => {
    const t = talks.get(live.turn);
    if (!t) throw new Error(NOT_HEARD);
    const show = () => live.say(t.words);
    t.grew = show;
    show();
    const e = await t.end;
    if (e.end === "done") return { says: t.words.trim() || NO_WORDS };
    // It was stopped before the page was loaded again.
    if (e.end === "stopped" && t.words.trim()) return { says: t.words.trim() };
    throw new Error(e.end === "stopped" ? "Stopped. Nothing was done." : (e.why ?? NOT_HEARD));
  };
  // Only words come back from a plan: it can do nothing here, and proposes nothing.
  const plans = thinkingPort(seam, think, {
    plug: "host",
    generated: true,
    unread: NOT_HEARD,
    // The window knows a turn by its app and its name alone. The page keeps the names of its asks for each person, so the one who has
    // the name is the one who asked.
    pickUp: async (asking, turn) =>
      talks.has(turn) && asking.who.kind === "person"
        ? { ask: { words: "Asked before.", context: { app: "wx", scope: [], selection: [], attachments: [] }, caller: { ...asking, who: { kind: "agent", name: "host", actingFor: asking.who.name, actingForId: asking.who.id }, how: "ask", where: "web" } }, think }
        : null,
  });
  // The app's own named actions, as they work with no agent.
  const floor = seamPort(seam, how.read, { plug: "none", unread: how.unread });
  const ports = [own, floor, plans] as const;

  /** An answer with who gave it and what it used. After a Stop, the tool's count comes a moment later. */
  const signed = async (turn: string, r: PortTurn): Promise<PortTurn> => {
    const t = talks.get(turn);
    const e = t ? (t.over ?? (await within(t.end, 1000))) : null;
    talks.delete(turn);
    if (!e || !("says" in r)) return r;
    return { ...r, ...(e.end === "stopped" && t?.words.trim() ? { stopped: true as const } : {}), ...(e.by ? { by: e.by } : {}), ...(e.used ? { used: e.used } : {}) };
  };

  let lists: readonly (readonly OpenAsk[])[] = [];
  let open: readonly OpenAsk[] = [];
  return {
    plug: own.plug,
    generated: own.generated,
    who: () => who ?? null,
    choose: () => void host.say({ say: "choose" }).catch(() => undefined),
    async send(ask) {
      const a = PortAsk.parse(ask);
      if (who === undefined) await within(whoKnown, 500);
      if (!who) return own.send(a);
      // A plain order names an action of the app's own, and needs no plan. A question is never read as an order.
      if (who === "nobody" || (!/\?\s*$/.test(a.words) && how.read(a.words, a.context))) return floor.send(a);
      const turn = a.turn ?? newTurn();
      const t = begin(turn);
      const { name } = who;
      const not = () => t.hear({ turn, end: "not sent", by: name, why: NOT_HEARD });
      void how
        .shows(a)
        .catch((): HostShow[] => [])
        .then((shows) => (t.stopped ? undefined : host.say({ say: "ask", turn, talk: a.talk ?? "talk", words: a.words, shows: fitShows(shows, a.words) })))
        .catch(not);
      return signed(turn, await plans.send({ ...a, turn }));
    },
    async pickUp(asking, turn) {
      const was = talks.get(turn);
      const t = was ?? begin(turn);
      if (!was) {
        const asked = host.say({ say: "pickUp", turn }).then(() => within(t.first, SOON_MS), () => null);
        if ((await asked) === null || t.over?.end === "gone") {
          talks.delete(turn);
          return (await own.pickUp?.(asking, turn)) ?? null;
        }
      }
      const r = await plans.pickUp?.(asking, turn);
      return r ? signed(turn, r) : null;
    },
    status: () => own.status() ?? floor.status() ?? plans.status(),
    open() {
      const now = ports.map((p) => p.open());
      if (now.some((l, i) => l !== lists[i])) {
        lists = now;
        open = now.filter((l) => l.length).length > 1 ? now.flat() : (now.find((l) => l.length) ?? now[0] ?? []);
      }
      return open;
    },
    respond: (asking, id, answer) => (ports.find((p) => p.open().some((o) => o.id === id)) ?? own).respond(asking, id, answer),
    async cancel(asking: Asking, turn: string) {
      const t = talks.get(turn);
      if (t && !t.over) {
        t.stopped = true;
        void host.say({ say: "stop", turn }).catch(() => undefined);
        return plans.cancel(asking, turn);
      }
      return (await floor.cancel(asking, turn)) || own.cancel(asking, turn);
    },
    resume: async (asking) => (await Promise.all([own.resume(asking), floor.resume(asking)])).flat(),
    watch(tell) {
      listen();
      heard.add(tell);
      const offs = ports.map((p) => p.watch(tell));
      return () => {
        heard.delete(tell);
        for (const f of offs) f();
        // A page of the app's that goes, as when a person switches projects, leaves nothing that listens.
        setTimeout(() => {
          if (heard.size) return;
          off?.();
          off = null;
        }, 0);
      };
    },
  };
}

/** The try that is open. A new press ends the last one, in the window and here. */
let lastTry: (() => void) | null = null;

export type SignedIn = { ok: true } | { ok: false; why: string };
/**
 * Signs a person in through their own browser, where they may be signed in already, as with GitHub or Google. Call it from the press.
 * `path` is a page of the app's own that asks for a yes and sends a code back, and `trade` is where its server takes that code
 * for a sign-in, and answers `{ ok: true }`: part 3 of the note of release 0.11.0. An app on better-auth has both from `@wxbase/sign-in`. Left
 * out, it is `${path}/trade`. The window never sees it. `opened` is called once the browser is open. When it gives back `ok`, this page is
 * signed in, so read it again. Null: there is no window here, so the app signs in as it does in a browser.
 */
export async function signInWithBrowser(path: string, how: { trade?: string; opened?: () => void; host?: WxHost | null; send?: typeof fetch } = {}): Promise<SignedIn | null> {
  const host = how.host === undefined ? hostHere() : how.host;
  if (!host) return null;
  const again = "That sign-in did not work. Press sign in again.";
  lastTry?.();
  return new Promise((done) => {
    const end = (r: SignedIn) => {
      off();
      if (lastTry === leave) lastTry = null;
      done(r);
    };
    const leave = () => end({ ok: false, why: "You pressed sign in again, so this try ended." });
    const off = host.hear((said) => {
      const m = FromHost.safeParse(said).data;
      if (!m || !("signIn" in m)) return;
      if (m.signIn === "opened") return how.opened?.();
      if (m.signIn === "no") return end({ ok: false, why: m.why });
      (how.send ?? fetch)(how.trade ?? `${path.split("?")[0]}/trade`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: m.code, secret: m.secret }) })
        .then(async (r): Promise<SignedIn> => {
          // A guard that sends a signed-out call to a page of its own ends in 200 too. Only the app's own word is a yes.
          const told = (await r.json().catch(() => null)) as { ok?: unknown; why?: string } | null;
          return r.ok && told?.ok === true ? { ok: true } : { ok: false, why: told?.why ?? again };
        })
        .catch((): SignedIn => ({ ok: false, why: again }))
        .then((r) => {
          // The browser waits for this, so its last page can say that the person is signed in.
          void host.say({ say: "signedIn", ok: r.ok }).catch(() => undefined);
          end(r);
        });
    });
    lastTry = leave;
    host.say({ say: "signIn", path }).catch(() => end({ ok: false, why: again }));
  });
}
