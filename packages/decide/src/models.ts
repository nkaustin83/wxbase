// The one file that names a model. Improvement 1: the version is pinned. A new version means a new calibration run
// and a new signature, so every line measured on another model stays closed.
// The id is as the Jev scoping brief read it on Dec 3: Jev 1.14 reached the AI Gateway on Oct 15, 2026 as
// typesafe-ai/jev-1.14.0. It is not read off a live response, because no live call exists. Holli's pass reads it.

export const MODELS = { decide: "typesafe-ai/jev-1.14.0" } as const;

/** Every call asks for these. Zero data retention, and no training on what is sent. Holli's default. */
export const GATEWAY = { zeroDataRetention: true, disallowPromptTraining: true } as const;
