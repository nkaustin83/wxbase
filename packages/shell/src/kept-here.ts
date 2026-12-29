// Step 2.12: what the mount makes when the app gives a door for what a person keeps: the lists, the book, and the rounds with
// the server. With no door there is none of this, and everything stays on the device, as before.
import type { Annotation, Asking, Person, Ref } from "@wxbase/contracts";
import type { BriefMarks } from "./brief";
import { marksKey, marksStore } from "./brief-marks";
import type { AppStore } from "./kept-keys";
import type { Follow } from "./kept-state";
import { type Bit, type KeptBook, keptBook, type KeptPart } from "./kept-book";
import { lastProjectPart, marksPart, notesPart, refsPart, settingsPart } from "./kept-parts";
import { type KeptDoor, keptSync } from "./kept-sync";
import { type OwnModeStore, withOwnMode } from "./own-mode";
import { lastProjectKey, type ProjectNow, projectStore } from "./project";
import { joinedVisits, type Visits, visitsKey, visitsPart, visitsStore } from "./visits";
import { notesKey, notesStore, parseSettings, pinsKey, pinsStore, type Settings, settingsKey, settingsStore, trayKey, trayStore } from "./settings";

export type KeptName = "pins" | "notes" | "marks" | "tray" | "settings" | "last" | "visits";
/** Step 2.24: where a person is changes with each step they take, so it goes to the server a little later, with what else changes. */
const VISIT_SOON_MS = 3_000;

export type KeptHereOptions = {
  door: KeptDoor;
  asking: Asking;
  me: Person;
  /** The app's store on this device, and the one of the project the page is in. */
  local: AppStore;
  mine: AppStore;
  /** The lab's other data has marks of its own. */
  apart?: string | undefined;
  /** The settings the base keeps. Null when the app keeps them itself. */
  settings: { ids: readonly string[]; fallback: Settings; own?: OwnModeStore | null | undefined } | null;
  /** The project the page is in, with the ones this person has now. One the app took away is not sent for. */
  project?: ProjectNow | null | undefined;
  now?: (() => number) | undefined;
};

export function keptHere({ door, asking, me, local, mine, apart, settings, project: within, now }: KeptHereOptions) {
  const here = asking.project;
  const storeOf = (project: string | undefined): AppStore => (project === here ? mine : projectStore(local, project, false));
  const no = (key: string, p?: string) => storeOf(p).getItem(key) === null;
  const settingsHere = settings ? settingsStore(local, settings.ids, settings.fallback) : null;
  const ownMode = settingsHere && settings?.own ? withOwnMode(settingsHere, settings.own) : null;
  /** One person's lists on this device. Before a sign-in, that is the id the app gave to someone it did not know. */
  const listsOf = (user: string) => ({
    pins: { ...refsPart("pin"), read: (p) => pinsStore(storeOf(p)).read(user), missing: (p) => no(pinsKey(user), p), write: (p, v) => pinsStore(storeOf(p)).write(user, v) } satisfies KeptPart<Ref[]>,
    tray: { ...refsPart("tray"), read: (p) => trayStore(storeOf(p)).read(user), missing: (p) => no(trayKey(user), p), write: (p, v) => trayStore(storeOf(p)).write(user, v) } satisfies KeptPart<Ref[]>,
    notes: { ...notesPart, read: (p) => notesStore(storeOf(p)).read(user), missing: (p) => no(notesKey(user), p), write: (p, v) => notesStore(storeOf(p)).write(user, v) } satisfies KeptPart<Annotation[]>,
    marks: { ...marksPart, read: (p) => marksStore(storeOf(p)).read(marksKey(user, apart)), write: (p, v) => marksStore(storeOf(p)).write(marksKey(user, apart), v) } satisfies KeptPart<BriefMarks>,
    // Step 2.24: where they were last, on each device. It is the person's, in every project.
    visits: { ...visitsPart, read: () => visitsStore(local).read(user), missing: () => local.getItem(visitsKey(user)) === null, write: (_p, v) => visitsStore(local).write(user, v) } satisfies KeptPart<Visits>,
    ...(settings && settingsHere
      ? {
          settings: {
            ...settingsPart(settings.fallback, (raw) => parseSettings(raw, settings.ids, settings.fallback), !!ownMode),
            read: () => (ownMode ?? settingsHere).read(user),
            missing: () => local.getItem(settingsKey(user)) === null,
            write: (_p, v) => (ownMode ? ownMode.take(user, v) : settingsHere.write(user, v)),
          } satisfies KeptPart<Settings>,
        }
      : {}),
    ...(here === undefined
      ? {}
      : {
          last: {
            ...lastProjectPart,
            // What the page opened by itself is on the device too, and it is no choice of the person's. The book knows theirs.
            read: () => (user === me.id ? book.lastProject()?.id : undefined) ?? local.getItem(lastProjectKey(user)),
            write: (_p, v) => (v === null ? local.removeItem(lastProjectKey(user)) : local.setItem(lastProjectKey(user), v)),
          } satisfies KeptPart<string | null>,
        }),
  });
  const parts = listsOf(me.id) as unknown as Readonly<Record<string, KeptPart<never>>>;
  const bookOf = (project: string | undefined): KeptBook => keptBook({ store: local, user: me.id, project, parts, had: door.had, ...(now ? { now } : {}) });
  const book = bookOf(here);
  book.begin();
  if (door.was !== undefined && door.was !== me.id) {
    // What this device kept before the person signed in joins their own, once, and leaves the old id, so the next person here does
    // not get it. A note of theirs is theirs by name now too.
    const was = door.was;
    const theirs = listsOf(was);
    const mineNow = (n: Annotation): Annotation => (n.by.kind === "person" && n.by.id === was ? { ...n, by: me } : n);
    let place = 0;
    const at = () => `0${String(place++).padStart(4, "0")}`;
    const none = () => undefined;
    const bits: Bit[] = [
      ...theirs.pins.split(theirs.pins.read(here), none, at),
      ...theirs.tray.split(theirs.tray.read(here), none, at),
      ...theirs.notes.split(theirs.notes.read(here).map(mineNow)),
      ...theirs.marks.split(theirs.marks.read(here)),
      ...(theirs.settings ? theirs.settings.split(theirs.settings.read()) : []),
    ];
    if (bits.length) book.join(bits);
    // A device has one entry, so a visitor's places go into the person's own for it, and not beside it.
    const left = theirs.visits.read();
    if (Object.keys(left).length) {
      const own = visitsStore(local).read(me.id);
      const both = joinedVisits(own, left);
      visitsStore(local).write(me.id, both);
      book.changed("visits", own, both);
    }
    for (const key of [pinsKey(was), trayKey(was), notesKey(was), marksKey(was, apart)]) mine.removeItem(key);
    local.removeItem(visitsKey(was));
    if (settings) local.removeItem(settingsKey(was));
    if (here !== undefined) local.removeItem(lastProjectKey(was));
  }
  const others = () => book.owing().filter((p) => within?.all.some((x) => x.id === p)).map((p) => ({ asking: { ...asking, project: p }, book: bookOf(p) }));
  const sync = keptSync({ door, asking, book, others });
  return {
    follow: (name: KeptName): Follow | undefined =>
      name in parts
        ? {
            changed(before, after) {
              book.changed(name, before, after);
              sync.soon(name === "visits" ? VISIT_SOON_MS : undefined);
            },
            listen: (f) => book.listen(name, f),
          }
        : undefined,
    start: sync.start,
    forget: sync.forget,
    /** The project this person used last, on any device, as far as this one knows. */
    last: book.lastProject,
    /** They use this one now. */
    used() {
      if (here === undefined || book.lastProject()?.id === here) return;
      local.setItem(lastProjectKey(me.id), here);
      book.changed("last", null, here);
      sync.soon();
    },
    late: () => sync.state() === "late",
    watch: sync.watch,
  };
}
export type KeptHere = ReturnType<typeof keptHere>;
