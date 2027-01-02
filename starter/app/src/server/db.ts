// The one database, for accounts and for what people make. To use a database server, this is the file to change: README.md shows how.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { NodeSqliteDialect } from "@better-auth/kysely-adapter/node-sqlite-dialect";
import { Kysely } from "kysely";

export const KIND = "sqlite";
/** Whether what it holds stays on the computer the app runs on. The sign-up page says so while it is true. */
export const onThisComputer = true;
/** What has to be set before this database can hold strangers' accounts. */
export const missing = (): string | null =>
  process.env.DATABASE_FILE ? null : "DATABASE_FILE is not set. Name a file on a disk that stays, like /var/lib/my-app/app.db. Many hosts throw the app's own folder away at each start, and every account with it. README.md says how to use a database server.";

/** The app's own tables. better-auth has its own, and `user` is one of them. Times are written as words, so they read the same in any database. */
export type Tables = {
  job: {
    id: string;
    /** Whose it is: the `id` of their account. Every read and every change names it. */
    person: string;
    name: string;
    says: string;
    /** Who it waits on: "you", another name, or nothing. */
    waits_on: string;
    since: string;
    state: "open" | "finished" | "gone";
    example: number;
  };
  /** What was done, in order. Undo reads `moved`: each job, with the state it had and the state it got. */
  did: { id: string; person: string; at: string; run: string; says: string; act: string | null; moved: string; undone: number };
  user: { id: string };
};

/** Once for the whole program. In development each change loads this file again, and a second connection would be left open. */
const kept = globalThis as { __db?: Kysely<Tables> };
export function db(): Kysely<Tables> {
  return (kept.__db ??= open());
}
function open() {
  // The path is the person's own setting. The bundler must not go looking for it.
  const at = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.DATABASE_FILE || "data/app.db");
  fs.mkdirSync(path.dirname(at), { recursive: true });
  const database = new DatabaseSync(at);
  // Readers never wait for a writer, and a second program on the same file waits a moment and does not fail.
  database.exec("pragma journal_mode = wal; pragma busy_timeout = 5000;");
  return new Kysely<Tables>({ dialect: new NodeSqliteDialect({ database }) });
}

/** Makes the app's own tables when they are not there. better-auth's come first, since these two name its `user`. */
export async function makeTables() {
  const d = db();
  await d.schema
    .createTable("job")
    .ifNotExists()
    .addColumn("id", "text", (c) => c.primaryKey())
    .addColumn("person", "text", (c) => c.notNull().references("user.id").onDelete("cascade"))
    .addColumn("name", "text", (c) => c.notNull())
    .addColumn("says", "text", (c) => c.notNull())
    .addColumn("waits_on", "text", (c) => c.notNull())
    .addColumn("since", "text", (c) => c.notNull())
    .addColumn("state", "text", (c) => c.notNull())
    .addColumn("example", "integer", (c) => c.notNull())
    .execute();
  await d.schema
    .createTable("did")
    .ifNotExists()
    .addColumn("id", "text", (c) => c.primaryKey())
    .addColumn("person", "text", (c) => c.notNull().references("user.id").onDelete("cascade"))
    .addColumn("at", "text", (c) => c.notNull())
    .addColumn("run", "text", (c) => c.notNull())
    .addColumn("says", "text", (c) => c.notNull())
    .addColumn("act", "text")
    .addColumn("moved", "text", (c) => c.notNull())
    .addColumn("undone", "integer", (c) => c.notNull())
    .execute();
  await d.schema.createIndex("job_person").ifNotExists().on("job").column("person").execute();
  await d.schema.createIndex("did_person").ifNotExists().on("did").column("person").execute();
}
