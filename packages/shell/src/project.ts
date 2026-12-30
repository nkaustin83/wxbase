// Step 2.11, rows L1, S7a and S8: an app may have projects. What a person keeps is kept by app, person and project, and
// settings by app and person. The base's stores name their keys as before, wx.<what>.<person>, and this keeps each under its
// project, wx.in.<project>.<what>.<person>. An app with no projects has none of this, so nothing it kept moves. Nothing here
// talks to a network, row S10.
import { putSet } from "./list-set";
import type { AgentPort, Asking, OpenAsk } from "@wxbase/contracts";
import { useEffect, useRef, useState } from "react";
import { type AppStore, appStore } from "./kept-keys";
import { type Place, pushProject, urlOf } from "./places";
import type { KeyStore } from "./settings";

/** One of the app's projects. `scope` is what the rail's scope line says for it, when that is more than its name. */
export type MountProject = { id: string; name: string; scope?: string | undefined };
/** The app's projects, as the app gives them. With none, or one, nothing a person sees changes. */
export type MountProjects = {
  /** Only the ones this person may open. The app's server refuses any other, whatever a page asks for. */
  all: readonly MountProject[];
  /** The one this person used last, on any device, when the app's server knows it as it sends the page. */
  last?: string | undefined;
  /** The one that takes what was kept before the app had projects. None: the first in the list. */
  before?: string | undefined;
  /** Told each time one opens, the first one too. */
  onOpen?: ((id: string) => void) | undefined;
};
/** The project the page is in, the rest of them, and a way to go to another. What the mount and its rail are told. */
export type ProjectNow = {
  id: string;
  all: readonly MountProject[];
  /** Step 2.24: `at`, the place to open there. With none, the project opens on the Brief. */
  go: (id: string, at?: Place) => void;
  /** The page chose it by itself: no address and no person named one. */
  guessed: boolean;
  /** Opens another in place of this one, so Back does not come to this one. For a guess that was wrong. */
  instead: (id: string) => void;
};

const WX = "wx.";
const partOf = (project: string) => encodeURIComponent(project).replace(/\./g, "%2E");

/**
 * One project's store, over the app's. `joins` says this project takes what was kept before the app had projects: each value
 * moves the first time it is read, and is gone from where it was, so it joins once.
 */
export function projectStore(store: AppStore, project: string | undefined, joins: boolean): AppStore {
  if (project === undefined) return store;
  const mine = `${WX}in.${partOf(project)}.`;
  const named = (key: string) => (key.startsWith(WX) ? `${mine}${key.slice(WX.length)}` : key);
  const move = (key: string) => {
    if (!joins || !key.startsWith(WX)) return;
    const old = store.getItem(key);
    if (old === null) return;
    if (store.getItem(named(key)) === null) store.setItem(named(key), old);
    store.removeItem(key);
  };
  return {
    getItem(key) {
      move(key);
      return store.getItem(named(key));
    },
    setItem(key, value) {
      move(key);
      store.setItem(named(key), value);
    },
    removeItem(key) {
      move(key);
      store.removeItem(named(key));
    },
    own(key) {
      const k = store.own(key);
      return k?.startsWith(mine) ? `${WX}${k.slice(mine.length)}` : null;
    },
  };
}
/** What the tab keeps for one project, like its places as they were left. A tab's keys are its own, so they name no app. */
export const tabStore = (tab: KeyStore, project: string | undefined, joins: boolean): KeyStore =>
  projectStore({ getItem: (k) => tab.getItem(k), setItem: (k, v) => tab.setItem(k, v), removeItem: (k) => tab.removeItem(k), own: (k) => k }, project, joins);

/**
 * The dock's port, as one project sees it. The app gives one plug for them all, so what waits for a yes in one project is not
 * shown in another, and is there when the person comes back. An ask that names no project is shown in each.
 */
export function portIn(port: AgentPort, project: string | undefined): AgentPort {
  if (project === undefined) return port;
  const here = (x: { project?: string | undefined }) => x.project === undefined || x.project === project;
  // The same list until something changes, as the port gives it, for a page that watches.
  let all: readonly OpenAsk[] | null = null;
  let mine: readonly OpenAsk[] = [];
  return {
    plug: port.plug,
    generated: port.generated,
    send: (ask) => port.send(ask),
    status() {
      const s = port.status();
      return s && here(s) ? s : null;
    },
    open() {
      const now = port.open();
      if (now !== all) {
        all = now;
        mine = now.filter(here);
      }
      return mine;
    },
    respond: (asking, ask, answer) => port.respond(asking, ask, answer),
    cancel: (asking, turn) => port.cancel(asking, turn),
    resume: async (asking) => (await port.resume(asking)).filter(here),
    ...(port.pickUp ? { pickUp: (asking: Asking, turn: string) => port.pickUp?.(asking, turn) ?? Promise.resolve(null) } : {}),
    watch: (tell) => port.watch(tell),
  };
}

const PROJECT = "project";
const known = (p: MountProjects | undefined, id: string | null | undefined): string | undefined => (typeof id === "string" && p?.all.some((x) => x.id === id) ? id : undefined);
/** The project an address names, when the app has it. */
export const projectInUrl = (url: URL, p: MountProjects | undefined): string | undefined => known(p, url.searchParams.get(PROJECT));
/**
 * An address with its project. `fresh` leaves out the place of the one before it, so the project opens on the Brief. Step 2.20: and what
 * its list was set to, when the app answers pages of rows. In another app that word is the app's own.
 */
export function urlInProject(from: URL, id: string, fresh: boolean, lists = false): URL {
  const url = new URL(from);
  url.searchParams.set(PROJECT, id);
  // Which layers of a record are open goes with the record, step 2.49. Elsewhere that word is the app's own.
  const its = from.searchParams.get("layout") === "record" ? ["layers"] : [];
  if (fresh) for (const k of ["layout", "of", ...its]) url.searchParams.delete(k);
  if (fresh && lists) putSet(url, undefined);
  return url;
}
/**
 * Row S8, Nate's pick on project-on-open: "The one I used last, on any device". A link's own project first. Then what the
 * app's server says. Then what this device holds. Then the first.
 */
export const projectToOpen = (p: MountProjects | undefined, url: URL, here: string | null): string | undefined => projectInUrl(url, p) ?? known(p, p?.last) ?? known(p, here) ?? p?.all[0]?.id;
/** Whether this project takes what was kept before the app had any. */
export const joinsBefore = (p: MountProjects | undefined, id: string | undefined): boolean => id !== undefined && id === (known(p, p?.before) ?? p?.all[0]?.id);

/** The project this person used last, on this device. It belongs to the person, as settings do, and to no project. */
export const lastProjectKey = (user: string) => `wx.project.${user}`;

/**
 * The project the page is in. The address names it when there are two or more, so a reload or a link opens the same one, and
 * Back returns to the project before. A switch on another device never moves a page that is open here.
 */
export function useProject(p: MountProjects | undefined, store: KeyStore, app: string, user: string, lists = false, pages = false): ProjectNow | null {
  const [local] = useState(() => appStore(store, app));
  const [picked, setPicked] = useState<string | undefined>(() => projectToOpen(p, new URL(window.location.href), local.getItem(lastProjectKey(user))));
  const [guessed, setGuessed] = useState(() => projectInUrl(new URL(window.location.href), p) === undefined);
  // An app may take a project away, or give its projects late, so what was picked is checked on each draw.
  const id = known(p, picked) ?? projectToOpen(p, new URL(window.location.href), local.getItem(lastProjectKey(user)));
  const several = (p?.all.length ?? 0) > 1;
  // Told once for each project that opens, not each time the app draws with a new function.
  const tell = useRef(p?.onOpen);
  useEffect(() => {
    tell.current = p?.onOpen;
  });
  useEffect(() => {
    if (id === undefined) return;
    if (several) {
      const url = new URL(window.location.href);
      if (url.searchParams.get(PROJECT) !== id) window.history.replaceState(window.history.state, "", urlInProject(url, id, false));
    }
    local.setItem(lastProjectKey(user), id);
    tell.current?.(id);
  }, [id, several, local, user]);
  useEffect(() => {
    const step = () => {
      const to = projectInUrl(new URL(window.location.href), p);
      if (to !== undefined) setPicked(to);
    };
    window.addEventListener("popstate", step);
    return () => window.removeEventListener("popstate", step);
  }, [p]);
  if (id === undefined || !p) return null;
  return {
    id,
    all: p.all,
    guessed,
    go: (to, at) => {
      if (to === id || known(p, to) === undefined) return;
      const url = urlInProject(new URL(window.location.href), to, true, lists);
      pushProject(at ? urlOf(at, url, pages, lists) : url);
      setGuessed(false);
      setPicked(to);
    },
    instead: (to) => {
      if (to === id || known(p, to) === undefined) return;
      window.history.replaceState(null, "", urlInProject(new URL(window.location.href), to, true, lists));
      setGuessed(false);
      setPicked(to);
    },
  };
}
