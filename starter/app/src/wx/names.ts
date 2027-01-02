// The lists and the actions both sides name: the page that asks, and the server that answers.
import type { Action, Ref } from "@wxbase/contracts";
import { app } from "./app";

/** A list is a record like any other. The place Jobs shows this one. */
export const JOBS: Ref = { app: app.id, type: "list", id: "jobs", label: "Jobs" };
export const OPEN: Ref = { app: app.id, type: "list", id: "open", label: "Open jobs" };

/** What an action reaches, and how it is taken back. Its verb is the button. One with a `form` opens it first. */
export const ADD: Action = { id: "add-job", verb: "Add a job", effect: { reach: "inside" }, takeBack: { way: "undo", how: "It is taken out again." }, form: { fields: [{ id: "name", kind: "words", label: "What is the job?", required: true }] } };
export const FINISH: Action = { id: "finish-job", verb: "Finish it", effect: { reach: "inside" }, takeBack: { way: "undo", how: "It is an open job again." } };
export const CLEAR: Action = { id: "clear-examples", verb: "Clear the examples", effect: { reach: "inside" }, takeBack: { way: "undo", how: "They are back as they were." } };
