import { Fragment, type ReactNode } from "react";

/**
 * Words as their sentences. A sentence ends at a full stop, a question mark or an exclamation mark, with a space and a
 * capital or a number after it. A no-break space there ends nothing, as in a figure's statements, step 1.103.
 */
export const sentencesOf = (words: string): string[] =>
  words
    .trim()
    .replace(/([.?!]["')\]]?)(?:(?![\u00a0\u2007\u202f\ufeff])\s)+(?=["'([]?[\p{Lu}\p{N}])/gu, "$1\n")
    .split("\n");

/**
 * One sentence, drawn so that it stays whole where it fits. The space between two is outside both, so a line ends there
 * first. One wider than its room breaks inside, into lines about as long as each other, so none ends in a word or two.
 * It sits by its first line: a box of its own sits by its last, and a key beside it dropped to the second line.
 */
export const Whole = ({ children, className = "inline-block" }: { children: ReactNode; className?: string | undefined }) => (
  <span data-sentence="" className={`${className} max-w-full align-top text-balance`}>
    {children}
  </span>
);

/**
 * Running words, each sentence whole where it fits. Step 1.103, row S17. Nate, Dec 22: "keeps all sentences on their own
 * lines." And before that, of the glance: "Fragments are visually unacceptable."
 */
export const Sentences = ({ words }: { words: string }) =>
  sentencesOf(words).map((s, i) => (
    // A text's sentences never change order, so where each one sits is its key.
    <Fragment key={i}>
      {i ? " " : null}
      <Whole>{s}</Whole>
    </Fragment>
  ));
