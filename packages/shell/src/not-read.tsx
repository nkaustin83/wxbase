import { Button, Notice } from "@wxbase/ui";

/** Step 1.93, row S5: what the page asked the app for and did not get, said in words, with a way to ask again. */
export function NotRead({ says, again }: { says: string; again: () => void }) {
  return (
    <div data-not-read="" className="grid content-start justify-items-start gap-2">
      <Notice kind="warning">{says}</Notice>
      <Button onClick={again}>Try again</Button>
    </div>
  );
}
