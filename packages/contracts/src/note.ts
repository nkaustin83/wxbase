// Annotations, row S28. Nate's words, Dec 5: "To me a mental post it would be the ability to right click on anything
// and create a pin-able and commentable artifact with it/from it/attached to it". And: "Annotation is exactly the word
// I was searching for." His answers: a link plus the thing's name and one line as they were, and only the person who
// made one comments on it, for now. It stays on the device until an app signs a person in, row S25.
import { z } from "zod";
import { Actor, Id, Ref, type Sentence, When, Words } from "./base";

/** A comment on a note. Only the person who made the note comments, for now, so a comment names no one. Row S7e. */
export const NoteComment = z.strictObject({ words: Words, at: When });
export type NoteComment = z.infer<typeof NoteComment>;

/**
 * A time a person shared a note's words into its thing's channel, as a line, row S28 from step 1.18. Nate's answer,
 * Dec 5: "Its own thing, mine, with a way to share it into the channel as a line". The note stays theirs: this only
 * remembers which line, when, and the words it shared.
 */
export const NoteShared = z.strictObject({ line: Id, at: When, words: Words });
export type NoteShared = z.infer<typeof NoteShared>;

/** A note a person attaches to a thing, its anchor. The anchor's label is its name as it was when the note was made. */
export const Annotation = z
  .strictObject({
    id: Id,
    /** The thing it is on: a link, with the thing's name as it was. */
    anchor: Ref,
    /** One line about the thing, as it was. */
    line: Words.optional(),
    words: Words,
    /** Who made it. A person: a note is theirs. */
    by: Actor,
    at: When,
    comments: z.array(NoteComment),
    /** Each time its words were shared into its thing's channel. A note never shared has none. */
    shared: z.array(NoteShared).optional(),
  })
  .refine((n) => n.by.kind === "person", "a note is a person's own");
export type Annotation = z.infer<typeof Annotation>;

/** A note as a pointer, so it opens as a float, pins to the rail, and goes in the tray like any record. */
export const noteRef = (n: Pick<Annotation, "id" | "anchor">): Ref => ({ app: "wx", type: "note", id: n.id, label: `A note on ${n.anchor.label}` });
/**
 * What a note says when it is shared into its thing's channel, row S28: its words, after a link back to the note. Only
 * the person who wrote it can open the link: the note stays theirs.
 */
export const sharedWords = (n: Pick<Annotation, "id" | "anchor" | "words">): Sentence => ({ text: `From my note: ${n.words.trim()}`, mentions: [{ words: "my note", to: noteRef(n) }] });
/** Whether a pointer is a note's. */
export const isNote = (p: { app: string; type: string }) => p.app === "wx" && p.type === "note";
