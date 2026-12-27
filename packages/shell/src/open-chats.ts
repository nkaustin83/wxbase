// Step 2.24, row S8: a chat that was not saved, when its tab is gone. It stays on this device, and waits at the dock of the next tab
// the person opens or looks at, once no other tab has it. Nate's pick, Dec 23: "Words not sent and chats stay on the device".
//
// A tab that has a chat holds a lock with that chat's name, which the browser lets go when the tab closes, however it closes. So two
// tabs never have one chat. A page with no locks, as one not on https, keeps a chat in its own tab, as before.
import { KEPT_GONE_DAYS } from "@wxbase/contracts";
import { type ChatState, openChatsKey as keyOf, readChat, talkLockName } from "./chat";
import { type Pending, readAsks } from "./live";
import type { KeyStore } from "./settings";

/** A chat as a tab left it, with what was still being answered in it. */
export type OpenChat = { at: string; chat: ChatState; asks: Pending[] };

const MOST = 10;
const GONE_MS = KEPT_GONE_DAYS * 86_400_000;
export function openChatStore(store: KeyStore, now: () => number = Date.now) {
  /** Every one, newest first. */
  const read = (user: string): OpenChat[] => {
    try {
      const v: unknown = JSON.parse(store.getItem(keyOf(user)) ?? "[]");
      if (!Array.isArray(v)) return [];
      return v
        .flatMap((x: Partial<OpenChat> | null) => {
          const chat = readChat(x?.chat);
          return x && chat && typeof x.at === "string" && now() - Date.parse(x.at) <= GONE_MS ? [{ at: x.at, chat, asks: readAsks(x.asks) }] : [];
        })
        .sort((a, b) => b.at.localeCompare(a.at));
    } catch {
      return [];
    }
  };
  /** False: no room on the device. The chat is still in its tab. */
  const write = (user: string, all: readonly OpenChat[]): boolean => {
    try {
      if (all.length) store.setItem(keyOf(user), JSON.stringify(all.slice(0, MOST)));
      else store.removeItem(keyOf(user));
      return true;
    } catch {
      return false;
    }
  };
  const but = (user: string, talk: string) => read(user).filter((c) => c.chat.talk !== talk);
  return {
    read,
    keep: (user: string, chat: ChatState, asks: readonly Pending[]) => void write(user, [{ at: new Date(now()).toISOString(), chat, asks: [...asks] }, ...but(user, chat.talk)]),
    drop(user: string, talk: string) {
      if (store.getItem(keyOf(user)) !== null) write(user, but(user, talk));
    },
    /** What a visitor left open is theirs once they sign in, and leaves the old name. */
    joins(was: string | undefined, user: string) {
      if (was === undefined || was === user) return;
      const theirs = read(was);
      const old = store.getItem(keyOf(was));
      // The old name goes first, so a full device has the room. If they do not fit even so, they stay where they were.
      store.removeItem(keyOf(was));
      if (!theirs.length || old === null) return;
      if (write(user, [...theirs, ...read(user)].sort((a, b) => b.at.localeCompare(a.at)))) return;
      try {
        store.setItem(keyOf(was), old);
      } catch {
        // It was there a moment ago. Another page took the room.
      }
    },
  };
}
export type OpenChats = ReturnType<typeof openChatStore>;

/** How long a tab waits for its own chat's lock. A page that is loaded again may come before its last one has let go. */
const OWN_MS = 1_500;
/**
 * How long a chat stands free before another tab takes it. A tab that is loaded again lets go of its chat as its page goes, and asks for
 * it as it comes back, so one that waited beside it would have it first.
 */
export const COMES_BACK_MS = 3_000;
const pause = (ms: number, stop: AbortSignal) =>
  new Promise<void>((done) => {
    if (stop.aborted) return done();
    const timer = setTimeout(done, ms);
    stop.addEventListener("abort", () => {
      clearTimeout(timer);
      done();
    }, { once: true });
  });
/** Whether an ask for a lock ended because its waiting did, and not because the browser gives none here, as to a page in a closed frame. */
const waitEnded = (e: unknown) => e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError");
/** The chats this tab holds, by their talk. One it has asked for is asked for once, however often the page draws. */
export function talkLocks(locks: Pick<LockManager, "request"> | undefined) {
  const held = new Map<string, () => void>();
  const asked = new Map<string, Promise<boolean>>();
  const wanted = new Set<string>();
  /** `refused`: what it says when the browser gives no locks here at all. */
  const once = (talk: string, how: LockOptions, refused = false): Promise<boolean> =>
    new Promise((done) => {
      locks
        ?.request(talkLockName(talk), how, (lock) => {
          // One that this tab went on from, before it came, is let go at once.
          const mine = !!lock && wanted.has(talk);
          done(mine);
          return mine ? new Promise<void>((go) => void held.set(talk, go)) : undefined;
        })
        .catch((e: unknown) => done(!waitEnded(e) && refused));
    });
  const take = (talk: string, ask: () => Promise<boolean>): Promise<boolean> => {
    if (!locks) return Promise.resolve(false);
    wanted.add(talk);
    const now = asked.get(talk);
    if (now) return now;
    const its = ask().then((mine) => {
      if (!mine) asked.delete(talk);
      return mine;
    });
    asked.set(talk, its);
    return its;
  };
  const letGo = (talk: string) => {
    wanted.delete(talk);
    // Asked for and not here yet: it is let go as it comes.
    if (!held.has(talk)) return;
    held.get(talk)?.();
    held.delete(talk);
    asked.delete(talk);
  };
  const free = (talk: string) => take(talk, () => once(talk, { ifAvailable: true }));
  const after = (talk: string, signal: AbortSignal) => take(talk, () => once(talk, { signal }));
  return {
    /** Whether this page can tell which tab has a chat. */
    can: !!locks,
    /** This tab's own chat. False: another tab has it, as when a tab was copied. */
    own: (talk: string) =>
      take(talk, async () => {
        // Where the browser refuses every lock, nobody can say that it is another's, so it stays this tab's.
        if (await once(talk, { signal: AbortSignal.timeout(OWN_MS) }, true)) return true;
        // The wait ran out. A busy machine is slow to answer too, so it is another tab's only when the browser says so.
        return wanted.has(talk) && once(talk, { ifAvailable: true }, true);
      }),
    /** One that no tab may have. False: one does. */
    free,
    /** One that a tab has, once that tab is gone and has not come back. False: the waiting was stopped. */
    async gone(talk: string, signal: AbortSignal): Promise<boolean> {
      while (await after(talk, signal)) {
        letGo(talk);
        await pause(COMES_BACK_MS, signal);
        if (signal.aborted) return false;
        if (await free(talk)) return true;
      }
      return false;
    },
    letGo,
  };
}
export type TalkLocks = ReturnType<typeof talkLocks>;
