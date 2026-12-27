// Step 2.29, from planning's read of step 2.22: a press whose answer never comes. A press that failed said so and opened its
// buttons. One the app never answered said nothing, and left every button shut for good. An act takes no signal, row A2, so the
// page can't call one off, and its words say that. An answer that comes late still counts: what was done was done.

/** How long a press waits before the page says that no answer came. */
export const ANSWER_WAIT_MS = 30_000;
/** What a press says when nothing came back. It may have been done, so it never says that it was not. */
export const NO_ANSWER = "No answer came back, so it may not be done. Look before you press again.";
/** And when it is still out. */
export const STILL_OUT = "No answer has come yet. It may still be done, and it can't be called off from here. Look before you press again.";

/** Waits for an answer, and calls `late` once when it is slow. The answer is still waited for, and lands whenever it comes. */
export function answered<T>(answer: Promise<T>, late: () => void): Promise<T> {
  const t = setTimeout(late, ANSWER_WAIT_MS);
  return answer.finally(() => clearTimeout(t));
}

/** Waits for an answer and gives up on a slow one, for a call that nothing waits on after that. */
export function inTime<T>(answer: Promise<T>): Promise<T> {
  return new Promise((yes, no) => {
    answered(answer, () => no(new Error(STILL_OUT))).then(yes, no);
  });
}
