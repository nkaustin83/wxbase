// What a page may ask, by name, and the shape each ask has to have. Anything else is refused before it reaches the engine.
import { type Actor, Act, Id, Pointer, Search } from "@wxbase/contracts";
import * as jobs from "./jobs";

type Person = Extract<Actor, { kind: "person" }>;
type Args = readonly unknown[];
/** What the page points at. It comes with the words the page shows for it, and those are left out here: a record is found by its id alone. */
const At = Pointer.strip();

export const CALLS = {
  resolve: (me: Person, [of]: Args) => jobs.resolve(me, At.parse(of)),
  actions: (me: Person, [on]: Args) => jobs.actions(me, At.array().min(1).max(200).parse(on)),
  feed: (me: Person) => jobs.feed(me),
  examples: (me: Person) => jobs.examples(me),
  glance: (me: Person) => jobs.glance(me),
  search: (me: Person, [ask]: Args) => jobs.search(me, Search.parse(ask)),
  history: (me: Person, [about]: Args) => jobs.history(me, At.optional().parse(about ?? undefined)),
  runs: (me: Person) => jobs.runs(me),
  run: (me: Person, [id]: Args) => jobs.run(me, Id.parse(id)),
  events: (me: Person, [id]: Args) => jobs.events(me, Id.parse(id)),
  act: (me: Person, [act]: Args) => jobs.act(me, Act.parse(act)),
  undo: (me: Person, [line]: Args) => jobs.undo(me, Id.parse(line)),
};
export type Calls = typeof CALLS;
