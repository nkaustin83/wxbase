"use client";
// The seam, from the page to this app's server. Each call goes to one address with its name and what it was given.
// `asking`, the first thing in every call, is what the page says about who is asking. It stays here: the server knows by the session.
import { Gone, type Outcome } from "@wxbase/contracts";
import type { MountSeam } from "@wxbase/shell";
import type { Calls } from "@/server/calls";
import { CLEAR, JOBS } from "./names";

async function ask<K extends keyof Calls>(call: K, args: readonly unknown[] = [], signal?: AbortSignal): Promise<Awaited<ReturnType<Calls[K]>>> {
  const r = await fetch("/api/wx", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ call, args }), ...(signal ? { signal } : {}) });
  if (r.status === 401) {
    // Signed out, here or in another tab. What was typed and not sent stays on this device.
    location.assign("/sign-in");
    return new Promise<never>(() => {});
  }
  const told = (await r.json().catch(() => null)) as { answer?: unknown; gone?: unknown; why?: string } | null;
  if (r.status === 404 && told?.gone) throw new Gone(typeof told.gone === "string" ? told.gone : undefined);
  if (!r.ok || !told) throw new Error(told?.why ?? "The app did not answer.");
  return told.answer as Awaited<ReturnType<Calls[K]>>;
}

export type HowMany = Awaited<ReturnType<Calls["examples"]>>;
export type AppSeam = MountSeam & {
  /** Puts every example away. What comes back takes that back, and is nothing when it did not work. */
  clearExamples: () => Promise<(() => Promise<boolean>) | null>;
  /** Tells how many of the jobs here are examples. */
  onExamples: (tell: (how: HowMany) => void) => void;
};

/** `me` is who the server said is signed in, for the acts this file makes itself. */
export function appSeam(me: { id: string; name: string }): AppSeam {
  let examples: (how: HowMany) => void = () => {};
  const listening = new Set<Parameters<MountSeam["changed"]>[1]>();
  /** What was done may leave something new that needs the person. So once the page has its answer, it reads that again. */
  const thenLook = (o: Outcome): Outcome => {
    if (o.outcome === "done")
      setTimeout(() => {
        for (const tell of listening) {
          tell("feed");
          tell("glance");
        }
      });
    return o;
  };
  return {
    resolve: (_asking, of) => ask("resolve", [of]),
    actions: (_asking, on) => ask("actions", [on]),
    async feed() {
      const [feed, how] = await Promise.all([ask("feed"), ask("examples")]);
      examples(how);
      return feed;
    },
    glance: () => ask("glance"),
    search: (_asking, words, signal) => ask("search", [words], signal),
    history: (_asking, about) => ask("history", about ? [about] : []),
    runs: () => ask("runs"),
    run: (_asking, id) => ask("run", [id]),
    act: async (act) => thenLook(await ask("act", [act])),
    undo: async (_asking, line) => thenLook(await ask("undo", [line])),
    events(_asking, id, listen) {
      let here = true;
      void ask("events", [id]).then((all) => all.forEach((e) => here && listen(e)), () => undefined);
      return () => {
        here = false;
      };
    },
    changed(_asking, tell) {
      listening.add(tell);
      return () => void listening.delete(tell);
    },

    clearExamples: async () => {
      const on = { app: JOBS.app, type: JOBS.type, id: JOBS.id };
      const did = thenLook(await ask("act", [{ request: { action: CLEAR.id, targets: [on], inputs: {} }, caller: { who: { kind: "person", ...me }, how: "click", where: "web" } }]));
      if (did.outcome !== "done") return null;
      return async () => {
        const line = (await ask("history")).find((h) => h.run === did.run && h.act);
        return !!line && thenLook(await ask("undo", [line.id])).outcome === "done";
      };
    },
    onExamples: (tell) => {
      examples = tell;
    },

    // The rest an app this small has no use for. Each still answers.
    outputs: async () => [],
    decide: async () => {
      throw new Error("Nothing waits for a yes in this app.");
    },
    resume: async () => ({ outcome: "refused", why: "Nothing here stops halfway." }),
    post: async () => ({ posted: false, why: "This app has no channels." }),
    talk: async (_asking, on) => ({ on: { ...on, label: "Talk" }, gone: false, lines: [], seen: null }),
    seen: async () => {},
    heard: async () => ({ talk: [], named: [], threads: [] }),
    landed: () => () => {},
  };
}
