// Release 0.11.0, rows A10, A15 and H3: what the mount does in the desktop window, and nowhere else. Who answers, what an ask on the
// person's own plan shows, and what the app's tab says. In a browser none of it runs.
import { type EntityView, type Feed, type HostShow, type HostWho, type Line, type PortAsk, textOf, type WxHost } from "@wxbase/contracts";
import type { Seam } from "@wxbase/seam";
import { type BriefMarks, lineMark, lineTitle } from "./brief";
import { isChat } from "./chat";

/** The person's own plan that answers here, by name, or null. */
export const planOf = (who: HostWho): string | null => (who && who !== "nobody" ? who.name : null);

/** Row A10: the ask box names who answers, before each ask. The app's own agent is named as the window's menu and its Settings name it. */
export const whoWords = (who: HostWho, plugged: boolean): string => (planOf(who) ? `${planOf(who)}, your plan` : who === "nobody" || !plugged ? "No agent" : "The app's own agent");

const tidy = (s: string) =>
  s
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");

/** The words an element shows, as a person sees them. The chat is left out: the agent has it. A Canvas is an app's own, in a root of its own. */
function wordsIn(el: Element): string {
  if (isChat(el) || el.matches("style, script") || el.checkVisibility?.() === false) return "";
  if (el.shadowRoot) return [...el.shadowRoot.children].map(wordsIn).join("\n");
  if (![...el.querySelectorAll("*")].some((x) => x.shadowRoot || isChat(x))) return el instanceof HTMLElement ? (el.innerText ?? el.textContent ?? "") : "";
  return [...el.children].map(wordsIn).join("\n");
}
/** What the place on the stage shows now. A place under a chat that fills the screen shows nothing. */
const placeWords = (): string => {
  const stage = document.querySelector('[data-region="stage"]');
  return (stage && tidy(wordsIn(stage))) || "It is not on the screen now.";
};

/** A record as its float shows it, in plain words. */
export function viewWords(v: EntityView): string {
  const parts = [
    v.says,
    v.badges.length ? `Marked: ${v.badges.map((b) => b.label).join(", ")}.` : "",
    ...v.sections.flatMap((s) => [s.label ? `${s.label}:` : "", ...s.rows.map((r) => `- ${r.label}: ${r.value}${r.line ? `. ${r.line}` : ""}`), s.text ?? "", ...(s.pictures ?? []).map((p) => ("heldBack" in p ? "" : `A picture: ${p.alt}`))]),
    v.evidence.length ? `From: ${v.evidence.map((e) => `${e.source}, as of ${e.asOf}`).join("; ")}.` : "",
  ];
  return parts.filter(Boolean).join("\n");
}

/** How long a record may take to be read. The window sends an ask only in the seconds after its press. */
const READ_MS = 2000;
/**
 * Row A15: what an ask shows the agent is what the chips over the ask box name, and nothing more. The place is what stands on the stage. A
 * record is read through the seam, as its float is. A file is its name.
 */
export async function showsOf(ask: PortAsk, seam: Pick<Seam, "resolve">): Promise<HostShow[]> {
  const { who, project } = ask.caller;
  if (who.kind !== "agent") return [];
  const asking = { who, ...(project === undefined ? {} : { project }) };
  // The place is read at once: the person may go on to another before a record is here.
  const places = ask.context.scope.map((r) => ({ name: r.label, text: placeWords() }));
  const picked = ask.context.selection.map(async (r) => {
    let late: ReturnType<typeof setTimeout> | undefined;
    const over = new Promise<string>((done) => (late = setTimeout(() => done("It could not be read in time."), READ_MS)));
    const text = await Promise.race([seam.resolve(asking, { app: r.app, type: r.type, id: r.id }).then(viewWords, () => "It could not be read."), over]);
    clearTimeout(late);
    return { name: r.label, text };
  });
  return [...places, ...(await Promise.all(picked)), ...ask.context.attachments.map((a) => ({ name: a.name, text: "A file the person put here. Only its name is given." }))];
}

/** Row A8: while the computer's own bar for voice typing is up, Escape puts that away and nothing of the page's. A chat stays open. */
export function escapeIsTheBars(host: WxHost): () => void {
  let up = false;
  const off = host.hear((m) => {
    if (m && typeof m === "object" && "bar" in m) up = m.bar === true;
  });
  const key = (e: KeyboardEvent) => {
    if (!up || e.key !== "Escape") return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  window.addEventListener("keydown", key, true);
  return () => {
    off();
    window.removeEventListener("keydown", key, true);
  };
}

/** The first thing that waits on the person, in one line, for the app's tab. The Brief's own order. */
export function firstWaits(feed: Feed | null, marks: BriefMarks, named: readonly Line[]): string | undefined {
  const cards = (feed?.cards ?? []).filter((c) => c.section === "decide" && !marks.done[c.id]);
  const card = cards.find((c) => c.id === marks.first && !marks.later[c.id]) ?? cards.find((c) => !marks.later[c.id]);
  if (card) return textOf(card.title);
  const line = named.find((l) => !marks.done[lineMark(l)] && !marks.later[lineMark(l)]);
  if (line) return lineTitle(line, null);
  return cards[0] ? textOf(cards[0].title) : undefined;
}
