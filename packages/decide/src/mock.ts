// A mock model for tests. It answers in the vendor's shape, so the one adapter is tested too. It never leaves the process.
import type { Model, ModelCall } from "./model";
import { MODELS } from "./models";

/**
 * One scripted answer. A yes or no gives the chance of yes. A pick gives the choice and every option's chance.
 * Null for a number means the answer leaves it out. Answered is the model id the answer reports, null for none.
 */
export type Scripted =
  | { yes: number | null; confidence: number | null; answered?: string | null }
  | { pick: string; probabilities: Record<string, number | null>; confidence: number | null; answered?: string | null }
  | { fail: string };

export type MockModel = Model & { readonly calls: ModelCall[] };

/** A model that answers from a script, by job. Every call it gets is kept, so a test can read what was sent. */
export function mockModel(script: (job: string, call: ModelCall) => Scripted, id: string = MODELS.decide): MockModel {
  const calls: ModelCall[] = [];
  return {
    id,
    calls,
    async evaluate(call) {
      calls.push(call);
      const answers: Record<string, unknown> = {};
      const confidence: Record<string, number> = {};
      let answered: string | null = id;
      for (const job of Object.keys(call.questions)) {
        const s = script(job, call);
        if ("fail" in s) throw new Error(s.fail);
        if (s.answered !== undefined) answered = s.answered;
        if (s.confidence !== null) confidence[job] = s.confidence;
        answers[job] = "yes" in s ? (s.yes === null ? {} : { probability: s.yes }) : { choice: s.pick, probabilities: Object.fromEntries(Object.entries(s.probabilities).filter(([, v]) => v !== null)) };
      }
      return {
        answers,
        usage: { inputTokens: 120, outputTokens: 0 },
        providerMetadata: { typesafe: { confidence }, gateway: { cost: "0.0000048" } },
        ...(answered === null ? {} : { response: { modelId: answered } }),
      };
    },
  };
}
