// The one address the page asks. The server decides who is asking, by their own session, and answers only that person's.
import { goneSays, isGone } from "@wxbase/contracts";
import { whoIsIn } from "@/server/auth";
import { CALLS, type Calls } from "@/server/calls";
import { origin } from "@/server/settings";

/** The longest ask, in letters. */
const LONGEST = 50_000;
const say = (status: number, body: object) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  // From a page of this app's own. A form on another site can't send JSON, and a script there can't send this origin.
  if (request.headers.get("origin") !== origin || !/^application\/json\s*(;|$)/i.test(request.headers.get("content-type") ?? "")) return say(403, { why: `This app answers only its own pages, at ${origin}.` });
  const me = await whoIsIn();
  if (!me) return say(401, { why: "You are not signed in." });

  const words = await request.text();
  let ask: { call?: unknown; args?: unknown } | null = null;
  if (words.length <= LONGEST) {
    try {
      ask = JSON.parse(words);
    } catch {
      // Not JSON. It is refused below.
    }
  }
  const name = ask?.call;
  if (typeof name !== "string" || !Object.hasOwn(CALLS, name) || !Array.isArray(ask?.args)) return say(400, { why: "This app does not know that ask." });
  try {
    return say(200, { answer: await CALLS[name as keyof Calls]({ kind: "person", id: me.id, name: me.name }, ask.args) });
  } catch (e) {
    if (isGone(e)) return say(404, { gone: goneSays(e) ?? true });
    if (e instanceof Error && e.name === "ZodError") return say(400, { why: "That ask is not in its shape." });
    // The reason is for whoever runs the app. The page gets no word of it, since it may name a file or a person.
    console.error(`The page asked for ${name}, and this went wrong:`, e);
    return say(500, { why: "The app could not answer." });
  }
}
