// What a model is to the lane, the model that is off, and the one adapter. Improvement 3: no job reads a vendor field.
// Only readAnswer below knows the shape a vendor answers in. Everything else sees a pick, its probability, and its confidence.
import type { Question } from "./formats";
// Type only: the call names what it asks for. A value import here would change module order between the two compilers.
import type { GATEWAY } from "./models";

/** A question as Jev takes it, built from the questions file at call time. */
export type BuiltQuestion = { type: "boolean"; instructions: string; criteria: { true: string; false: string } } | { type: "choice"; instructions: string; criteria: Record<string, string> };

/** What the lane sends. The state is the app's, read as data. The questions are built, never typed into a prompt. */
export type ModelCall = { state: Record<string, unknown>; questions: Record<string, BuiltQuestion>; gateway: typeof GATEWAY };

/** A model the lane can ask. Its answer is the vendor's own shape, read only by readAnswer. */
export type Model = { readonly id: string; evaluate(call: ModelCall): Promise<unknown> };

/** Row J10: every model switched off. The lane asks it nothing and every job returns its floor. */
export const off: Model = {
  id: "off",
  evaluate: () => Promise.reject(new Error("The model is off.")),
};

/** One answer, read. A pick, how likely, how confident, and the rest of the answers, likeliest first. */
export type Answer = {
  pick: string;
  probability: number;
  confidence: number;
  ranked: { answer: string; probability: number }[];
};

/** What the call cost, as far as the answer says. Never the person's words. */
export type Spend = { answered: string | null; tokensIn: number | null; tokensOut: number | null; costUsd: number | null };

export type Read = ({ ok: true; answer: Answer } | { ok: false; missing: "probability" | "confidence" | "pick" }) & Spend;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const at = (o: unknown, ...path: string[]): unknown => path.reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), o);

/**
 * Reads one question's answer out of the vendor's response. The shape is the AI SDK's evaluate result, as Holli's
 * route.ts reads it: answers by question id, a choice with its probabilities, the confidence under the provider's
 * metadata, the cost under the gateway's. The model id is the response's own. Holli's pass confirms it on a live call.
 * Improvement 2: a missing number fails. It is never taken as 1.
 */
export function readAnswer(raw: unknown, id: string, question: Question): Read {
  const spend: Spend = {
    answered: typeof at(raw, "response", "modelId") === "string" ? (at(raw, "response", "modelId") as string) : null,
    tokensIn: num(at(raw, "usage", "inputTokens")),
    tokensOut: num(at(raw, "usage", "outputTokens")),
    costUsd: num(at(raw, "providerMetadata", "gateway", "cost")),
  };
  const confidence = num(at(raw, "providerMetadata", "typesafe", "confidence", id));
  let ranked: { answer: string; probability: number }[];
  let pick: string;
  if (question.type === "yes-no") {
    const p = num(at(raw, "answers", id, "probability"));
    if (p === null) return { ok: false, missing: "probability", ...spend };
    ranked = [
      { answer: "yes", probability: p },
      { answer: "no", probability: 1 - p },
    ];
    pick = p >= 0.5 ? "yes" : "no";
  } else {
    const probabilities = at(raw, "answers", id, "probabilities");
    const choice = at(raw, "answers", id, "choice");
    if (typeof choice !== "string" || !(choice in question.options)) return { ok: false, missing: "pick", ...spend };
    ranked = Object.keys(question.options).map((answer) => ({ answer, probability: num(at(probabilities, answer)) ?? Number.NaN }));
    if (Number.isNaN(ranked.find((r) => r.answer === choice)?.probability)) return { ok: false, missing: "probability", ...spend };
    ranked = ranked.filter((r) => !Number.isNaN(r.probability));
    pick = choice;
  }
  if (confidence === null) return { ok: false, missing: "confidence", ...spend };
  ranked.sort((a, b) => b.probability - a.probability);
  const picked = ranked.find((r) => r.answer === pick);
  if (!picked) return { ok: false, missing: "pick", ...spend };
  return { ok: true, answer: { pick, probability: picked.probability, confidence, ranked }, ...spend };
}
