// Step 2.24, row S8: this tab's chat, kept on the device while it is not saved, and one from a tab that is gone, taken up at the dock.
import { useEffect, useRef, useState } from "react";
import { type ChatState, chatUnsaved } from "./chat";
import type { Pending } from "./live";
import { type OpenChat, openChatStore, talkLocks } from "./open-chats";
import type { KeyStore } from "./settings";

/** One for the page's life, not the mount's: a chat left in one project of this tab is still this tab's. */
let locksHere: ReturnType<typeof talkLocks> | undefined;
const pageLocks = () => (locksHere ??= talkLocks(typeof navigator === "undefined" ? undefined : navigator.locks));

type OpenChatOptions = {
  /** An app with no chat keeps none. */
  off: boolean;
  store: KeyStore;
  user: string;
  was: string | undefined;
  chat: ChatState;
  pending: readonly Pending[];
  /** What has not ended, with the words that came so far. */
  asks: () => readonly Pending[];
  /** A chat whose tab is gone is this tab's now. */
  take: (c: OpenChat) => void;
  /** Another tab has this very chat, as when a person copied the tab. It is that tab's. */
  empty: (talk: string) => void;
};
export function useOpenChats(o: OpenChatOptions) {
  const { store, user, was, chat, pending } = o;
  const [locks] = useState(pageLocks);
  const [kept] = useState(() => {
    const s = openChatStore(store);
    s.joins(was, user);
    return s;
  });
  const off = o.off || !locks.can;
  const latest = useRef(o);
  useEffect(() => {
    latest.current = o;
  });
  // Its own, from its first draw to the next chat. One that was emptied or saved leaves the device's list. A saved one is on the Kept
  // tab, where any tab may open it, so nobody has it alone.
  const theirs = useRef(new Set<string>());
  const last = useRef<string | null>(null);
  const talk = chat.talk;
  const saved = !!chat.kept;
  useEffect(() => {
    if (off) return undefined;
    let over = false;
    const others = theirs.current;
    const was = last.current;
    last.current = talk;
    if (was !== null && was !== talk) {
      if (!others.has(was)) kept.drop(user, was);
      locks.letGo(was);
    }
    if (saved) return undefined;
    void locks.own(talk).then((mine) => {
      if (mine) others.delete(talk);
      if (mine || over) return;
      others.add(talk);
      latest.current.empty(talk);
    });
    return () => {
      over = true;
    };
  }, [off, talk, saved, locks, kept, user]);
  useEffect(() => {
    if (off) return undefined;
    const keep = () => {
      const now = latest.current;
      if (chatUnsaved(now.chat) || now.pending.length) kept.keep(user, now.chat, now.asks());
      else kept.drop(user, now.chat.talk);
    };
    keep();
    // As the page goes, with the words that came until then. A phone may end a page it has put away, and says nothing of it.
    const away = () => {
      if (document.visibilityState === "hidden") keep();
    };
    window.addEventListener("pagehide", keep);
    document.addEventListener("visibilitychange", away);
    return () => {
      window.removeEventListener("pagehide", keep);
      document.removeEventListener("visibilitychange", away);
    };
  }, [off, chat, pending, kept, user]);
  // One whose tab is gone, for a tab with no chat of its own: as it opens, each time the person looks at it, and while they do.
  const waiting = useRef<AbortController | null>(null);
  useEffect(() => {
    if (off) return undefined;
    let over = false;
    const free = () => {
      const { chat: c, pending: p } = latest.current;
      return !over && !c.open && !c.lines.length && !c.kept && !p.length;
    };
    const stop = () => {
      waiting.current?.abort();
      waiting.current = null;
    };
    // One look at a time: a tab that comes into view is told so twice, and the second look asks for nothing the first still holds.
    let before: Promise<unknown> = Promise.resolve();
    const seen = () => {
      stop();
      if (document.visibilityState !== "visible" || !free()) return;
      const wait = new AbortController();
      waiting.current = wait;
      /** This tab has its lock now. The chat is this tab's, if it is still kept and this tab still has none. */
      const got = (its: string) => {
        const still = kept.read(user).find((c) => c.chat.talk === its);
        if (!still || wait.signal.aborted || !free()) return locks.letGo(its);
        stop();
        return latest.current.take(still);
      };
      const others = () => kept.read(user).filter((c) => c.chat.talk !== latest.current.chat.talk);
      const last = before;
      before = (async () => {
        await last;
        // The newest that no tab has. With none, the first whose tab is gone: one that was just closed may take a moment.
        for (const c of others()) {
          if (wait.signal.aborted) return;
          if (await locks.free(c.chat.talk)) return got(c.chat.talk);
        }
        if (wait.signal.aborted) return;
        await Promise.all(others().map((c) => locks.gone(c.chat.talk, wait.signal).then((mine) => mine && got(c.chat.talk))));
      })();
    };
    seen();
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("focus", seen);
    return () => {
      over = true;
      stop();
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("focus", seen);
    };
  }, [off, kept, locks, user]);
  // A chat of its own ends the waiting for another.
  const busy = chat.open || chat.lines.length > 0 || !!chat.kept || pending.length > 0;
  useEffect(() => {
    if (busy) waiting.current?.abort();
  }, [busy]);
}
