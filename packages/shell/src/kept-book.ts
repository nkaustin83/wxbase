// The device's side of what a person keeps. Step 2.12, rows S8, S7a, S25 and S28. The lists stay on the device as they were:
// the pins, the notes, the Brief's marks, the tray, the settings. Beside them, for an app that gives a door to its server, is
// a book of small entries: what each thing is, when it was made, and whether the server has it. A change writes its list and
// its line in the book in one go, so what is on screen never waits for the network. What the server knows is newer writes the
// line and then the list.
//
// Everything reads the device again before it writes, so two tabs never write over each other. The rule for which entry stays
// is in the contracts, kept.ts, and the server runs the same one.
import { type KeptAnswer, KEPT_GONE_DAYS, type KeptEntry, type KeptKind, keptAt, keptCount, keptName, keptTime, ofPerson } from "@wxbase/contracts";
import type { KeyStore } from "./settings";

const DAY = 86_400_000;

/** One thing as the book writes it: what it is, and its value. */
export type Bit = { kind: KeptKind; key: string; value: unknown };
/** One list the page keeps whole, and how it is made into entries and back. */
export type KeptPart<T> = {
  kinds: readonly KeptKind[];
  /** The list as entries. `held` is the value the book holds, and `place` is where a new thing goes in the order. */
  split(list: T, held: (kind: KeptKind, key: string) => unknown, place: (index: number) => string): Bit[];
  /** The entries as the list. One it cannot read is left out. */
  join(bits: readonly Bit[]): T;
  /** Whether it can read this one. The book never takes one it cannot read for one that was taken away. */
  reads(bit: Bit): boolean;
  /** The list as the device holds it, for one project, and how to write it. */
  read(project: string | undefined): T;
  /** Step 2.17: whether the device has no such list at all. The base writes an empty list as one, so a missing one is no change of the person's. */
  missing?(project: string | undefined): boolean;
  write(project: string | undefined, list: T): void;
};

/** One line of the book: an entry, whether the server has it, and whether it came with the person when they signed in. */
type Row = { p?: string; k: KeptKind; y: string; v: unknown; a: string; s?: 1; j?: 1 };
type Book = { rows: Row[]; /** When each project was last read, by the server's clock. */ read: Record<string, string>; forgot?: string; /** The server's clock less the device's. */ ahead?: number };

const nameOf = (r: Pick<Row, "p" | "k" | "y">) => keptName({ project: r.p, kind: r.k, key: r.y });
/** The same thing in the same words, whatever order its fields came in. A database may give them back in its own. */
const steady = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(steady) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, steady(x)])) : v;
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(steady(a)) === JSON.stringify(steady(b));
const entryOf = (r: Row): KeptEntry => ({ ...(r.p === undefined ? {} : { project: r.p }), kind: r.k, key: r.y, value: r.v, at: r.a });
const rowOf = (e: KeptEntry): Row => ({ ...(e.project === undefined ? {} : { p: e.project }), k: e.kind, y: e.key, v: e.value ?? null, a: e.at, s: 1 });

export type BookOptions = {
  store: KeyStore;
  user: string;
  project?: string | undefined;
  parts: Readonly<Record<string, KeptPart<never>>>;
  /** Whether the app's own server already holds this device's old copy of a kind. */
  had?: ((kind: "pin" | "note") => boolean) | undefined;
  now?: () => number;
};

const bookKey = (user: string) => `wx.kept.${user}`;
const deviceKey = "wx.device";
const newDevice = () => Math.random().toString(36).slice(2, 8).padEnd(6, "0");
/** This device's own mark: six letters and numbers, made once, that say nothing of the device. */
export function deviceMark(store: KeyStore): string {
  const id = store.getItem(deviceKey);
  if (id && /^[0-9a-z]{6}$/.test(id)) return id;
  const made = newDevice();
  try {
    store.setItem(deviceKey, made);
  } catch {
    // No room on the device. It has this mark until the page goes.
  }
  return made;
}

export function keptBook({ store, user, project, parts, had, now = Date.now }: BookOptions) {
  const mine = (r: Pick<Row, "p" | "k">) => (ofPerson(r.k) ? r.p === undefined : r.p === project);
  const placeIn = (kind: KeptKind) => (ofPerson(kind) || project === undefined ? {} : { p: project });
  const open = (): Book => {
    try {
      const b = JSON.parse(store.getItem(bookKey(user)) ?? "null") as Partial<Book> | null;
      return { rows: Array.isArray(b?.rows) ? b.rows : [], read: b?.read ?? {}, ...(b?.forgot ? { forgot: b.forgot } : {}), ...(b?.ahead ? { ahead: b.ahead } : {}) };
    } catch {
      return { rows: [], read: {} };
    }
  };
  const close = (b: Book) => {
    try {
      store.setItem(bookKey(user), JSON.stringify(b));
    } catch {
      // No room on the device. The page goes on with what the person changed.
    }
  };
  /** The next time, after every one the book holds, by the server's clock when it is known. */
  const stamper = (b: Book) => {
    const id = deviceMark(store);
    let last = { t: Number.NEGATIVE_INFINITY, n: 0 };
    for (const r of b.rows) {
      const t = keptTime(r.a);
      const n = keptCount(r.a);
      if (t > last.t || (t === last.t && n > last.n)) last = { t, n };
    }
    return (final = false) => {
      const t = now() + (b.ahead ?? 0);
      last = t > last.t ? { t, n: 0 } : { t: last.t, n: last.n + 1 };
      return keptAt(last.t, last.n, id, final);
    };
  };
  const partOf = (kind: KeptKind) => Object.entries(parts).find(([, p]) => p.kinds.includes(kind));
  const heard = new Map<string, Set<() => void>>();
  const tell = (names: Iterable<string>) => {
    for (const n of names) for (const f of heard.get(n) ?? []) f();
  };

  /** Writes a list's difference into the book. `before` is the list as it was: what did not change there is not new now. */
  const note = (b: Book, name: string, before: unknown, after: unknown): boolean => {
    const part = parts[name] as KeptPart<unknown> | undefined;
    if (!part) return false;
    const next = stamper(b);
    const at = new Map(b.rows.map((r) => [nameOf(r), r]));
    const held = (kind: KeptKind, key: string) => at.get(nameOf({ ...placeIn(kind), k: kind, y: key }))?.v;
    const old = (i: number) => `0${String(i).padStart(4, "0")}`;
    const was = new Map(part.split(before, held, old).map((x) => [`${x.kind} ${x.key}`, x.value]));
    let moved = false;
    const seen = new Set<string>();
    for (const bit of part.split(after, held, () => next())) {
      const row: Row = { ...placeIn(bit.kind), k: bit.kind, y: bit.key, v: bit.value, a: "" };
      const id = nameOf(row);
      seen.add(id);
      const has = at.get(id);
      if (has && same(has.v, bit.value)) continue;
      moved = true;
      const kept = !has && was.has(`${bit.kind} ${bit.key}`) ? { v: was.get(`${bit.kind} ${bit.key}`) } : null;
      // Kept before the book was, and as it was: it has no time. One that changed now has this one.
      if (kept && sameBut(kept.v, bit.value)) at.set(id, { ...row, v: kept.v, ...((bit.kind === "pin" || bit.kind === "note") && had?.(bit.kind) ? { s: 1 as const } : {}) });
      else at.set(id, { ...row, a: next() });
    }
    for (const [id, r] of at) {
      if (!mine(r) || !part.kinds.includes(r.k) || r.v === null || seen.has(id) || !part.reads({ kind: r.k, key: r.y, value: r.v })) continue;
      moved = true;
      at.set(id, { ...(r.p === undefined ? {} : { p: r.p }), k: r.k, y: r.y, v: null, a: next(r.k === "note") });
    }
    if (moved) b.rows = [...at.values()];
    return moved;
  };
  /** The same thing, but for its place in the order, which a list from before has none of. */
  const sameBut = (a: unknown, b: unknown) => {
    const bareOf = (v: unknown) => (v && typeof v === "object" && "place" in v ? { ...v, place: "" } : v);
    return same(bareOf(a), bareOf(b));
  };
  /** Makes a part's list again from the book, for one project. */
  const draw = (b: Book, name: string, at: string | undefined) => {
    const part = parts[name] as KeptPart<unknown> | undefined;
    if (!part) return;
    const bits = b.rows.filter((r) => part.kinds.includes(r.k) && r.v !== null && r.p === at).map((r) => ({ kind: r.k, key: r.y, value: r.v }));
    part.write(at, part.join(bits));
  };

  return {
    /**
     * Puts what the device already keeps in the book, once each. A list another page changed is caught up with. Step 2.17: one that is
     * missing, as when an app's own sync took it off the device, is made again from the book. Before, that read as all of it taken out,
     * and the going was sent to the person's other devices.
     */
    begin() {
      const b = open();
      let moved = false;
      for (const [name, part] of Object.entries(parts)) {
        if (part.missing?.(project) && b.rows.some((r) => mine(r) && part.kinds.includes(r.k) && r.v !== null)) {
          draw(b, name, part.kinds.some(ofPerson) ? undefined : project);
          continue;
        }
        const list = (part as KeptPart<unknown>).read(project);
        moved = note(b, name, list, list) || moved;
      }
      if (moved) close(b);
    },
    /** A part's list changed here, and is on the device already. */
    changed(name: string, before: unknown, after: unknown) {
      const b = open();
      if (note(b, name, before, after)) close(b);
    },
    /**
     * What another id kept on this device joins this person's own, once. It adds only what they do not have. The caller takes it
     * out from under the old id.
     */
    join(bits: readonly Bit[]) {
      const b = open();
      const has = new Set(b.rows.filter((r) => r.v !== null).map(nameOf));
      for (const bit of bits) {
        const row: Row = { ...placeIn(bit.kind), k: bit.kind, y: bit.key, v: bit.value, a: "", j: 1 };
        if (has.has(nameOf(row))) continue;
        b.rows = [...b.rows.filter((r) => nameOf(r) !== nameOf(row)), row];
      }
      close(b);
      const names = [...new Set(bits.flatMap((x) => partOf(x.kind)?.[0] ?? []))];
      for (const n of names) draw(b, n, n in parts && (parts[n] as KeptPart<unknown>).kinds.some(ofPerson) ? undefined : project);
      tell(names);
    },
    /** What the server does not have yet, for this project and for the person. Null: it must be read first. */
    waiting(): KeptEntry[] | null {
      const rows = open().rows.filter((r) => mine(r) && !r.s);
      return rows.some((r) => r.j) ? null : rows.map(entryOf);
    },
    /** Whether anything here is not on the server. */
    owes: () => open().rows.some((r) => mine(r) && !r.s),
    /** The other projects with something the server does not have, as when a person changed one thing and went to the next at once. */
    owing: (): string[] => [...new Set(open().rows.flatMap((r) => (r.p !== undefined && r.p !== project && !r.s ? [r.p] : [])))],
    /**
     * The server's answer. `sent` is what went with the ask. Everything that is newer there is here after it. False: the server
     * answered, and still does not hold something that was just sent.
     */
    take(answer: KeptAnswer, sent: readonly KeptEntry[] = []): boolean {
      const b = open();
      const read = project ?? "";
      const serverNow = Date.parse(answer.now);
      // Step 2.24: another tab forgot it all after the server made this answer. What it brings is what was forgotten.
      if (b.forgot && serverNow < Date.parse(b.forgot)) return true;
      const last = b.read[read];
      // Away longer than a thing taken away is remembered, or never here before: the server's list is the record.
      const record = last === undefined || serverNow - Date.parse(last) > KEPT_GONE_DAYS * DAY;
      const forgotNow = answer.forgotAt !== undefined && answer.forgotAt !== b.forgot;
      const forgot = answer.forgotAt === undefined ? null : Date.parse(answer.forgotAt);
      b.ahead = serverNow - now();
      b.read[read] = answer.now;
      if (answer.forgotAt) b.forgot = answer.forgotAt;
      const theirs = new Map(answer.entries.map((e) => [keptName(e), e]));
      const went = new Map(sent.map((e) => [keptName(e), e.at]));
      const moved = new Set<string>();
      const move = (r: Row) => {
        const part = partOf(r.k);
        if (part) moved.add(`${part[0]} ${r.p ?? ""}`);
      };
      const before = b.rows;
      const next: Row[] = [];
      const joining: Row[] = [];
      let held = true;
      for (const r of before) {
        const id = nameOf(r);
        const t = theirs.get(id);
        theirs.delete(id);
        // Another project's lines are not in this answer. A forgetting is of every project.
        if (!mine(r)) {
          if (forgotNow && (r.s || keptTime(r.a) <= (forgot ?? 0))) move(r);
          else next.push(r);
          continue;
        }
        if (r.j) {
          if (t && t.value !== null) {
            next.push(rowOf(t));
            if (!same(t.value, r.v)) move(r);
          } else joining.push(r);
          continue;
        }
        const justSent = went.get(id) === r.a;
        if (t) {
          if (justSent || t.at >= r.a) {
            next.push(rowOf(t));
            if (!same(t.value ?? null, r.v)) move(r);
          } else {
            const { s: _s, ...again } = r;
            next.push(again);
          }
          continue;
        }
        // The server does not hold it.
        const gone = forgot !== null && keptTime(r.a) <= forgot;
        if (gone || (forgotNow && r.s) || (r.s && (record || r.v === null))) {
          if (r.v !== null) move(r);
          continue;
        }
        // It should: it lost it, or it never came. It goes again.
        const { s: _s, ...again } = r;
        next.push(again);
        if (justSent) held = false;
      }
      for (const t of theirs.values()) {
        const r = rowOf(t);
        next.push(r);
        if (r.v !== null) move(r);
      }
      b.rows = next;
      if (joining.length) {
        const stamp = stamper(b);
        b.rows = [...next, ...joining.map(({ j: _j, s: _s, ...r }) => ({ ...r, a: stamp() }))];
      }
      close(b);
      for (const m of moved) {
        const [name = "", at = ""] = m.split(" ");
        draw(b, name, at || undefined);
      }
      tell(new Set([...moved].map((m) => m.split(" ")[0] ?? "")));
      return held;
    },
    /** The person forgot it all, here. Nothing is left in the book or in a list, whatever its time says. */
    forget(answer: KeptAnswer) {
      const was = open();
      const spots = new Set(was.rows.flatMap((r) => { const p = partOf(r.k); return p ? [`${p[0]} ${r.p ?? ""}`] : []; }));
      const b: Book = { rows: [], read: { [project ?? ""]: answer.now }, ahead: Date.parse(answer.now) - now(), ...(answer.forgotAt ? { forgot: answer.forgotAt } : {}) };
      close(b);
      for (const m of spots) {
        const [name = "", at = ""] = m.split(" ");
        draw(b, name, at || undefined);
      }
      tell(Object.keys(parts));
    },
    /** Tells a part when its list changed from elsewhere. It returns the way to stop. */
    listen(name: string, f: () => void) {
      const set = heard.get(name) ?? new Set();
      heard.set(name, set.add(f));
      return () => void set.delete(f);
    },
    /** What the book holds of the person's last project, and whether the server has it. */
    lastProject(): { id: string; sent: boolean } | null {
      const r = open().rows.find((x) => x.k === "project" && x.y === "last");
      return typeof r?.v === "string" ? { id: r.v, sent: r.s === 1 } : null;
    },
  };
}
export type KeptBook = ReturnType<typeof keptBook>;
