// Questions are built at call time from the questions file and the app's own fixed lists. Never typed into a prompt.
// Improvement 5: a fingerprint of what the model is asked. A line measured on other words stays closed.
import type { QuestionsFile } from "./formats";
import type { BuiltQuestion } from "./model";

/**
 * Checks a pick against the app's fixed list for it. Every value on the list needs its option, and nothing else is one.
 * So adding a value to the app's list without a sentence for it fails here, not on a screen.
 */
export function listProblems(file: QuestionsFile, job: string, list: readonly string[], noun = "job"): string[] {
  const q = file.jobs[job]?.question;
  if (!q) return [`there is no ${noun} called ${job}`];
  if (q.type !== "pick") return [`${job} is a yes or no, so it takes no list`];
  const have = Object.keys(q.options);
  return [...list.filter((v) => !have.includes(v)).map((v) => `${job} has no option for ${v}`), ...have.filter((v) => !list.includes(v)).map((v) => `${job} offers ${v}, which is not on the list`)];
}

/** The one question a job asks, as Jev takes it. The house rule rides on every question. */
export function buildQuestions(file: QuestionsFile, job: string, noun = "job"): Record<string, BuiltQuestion> {
  const j = file.jobs[job];
  if (!j) throw new Error(`There is no ${noun} called ${job}.`);
  const q = j.question;
  const instructions = `${file.rules} ${q.question}`;
  return { [job]: q.type === "yes-no" ? { type: "boolean", instructions, criteria: { true: q.yes, false: q.no } } : { type: "choice", instructions, criteria: { ...q.options } } };
}

/** Keys in a fixed order, so the same questions always give the same text. */
const canonical = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(canonical).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v);

/** A fingerprint of exactly what a job asks: its built question, house rule included. SHA-256, as hex. */
export async function fingerprint(file: QuestionsFile, job: string): Promise<string> {
  const bytes = new TextEncoder().encode(canonical(buildQuestions(file, job)));
  const hash = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
