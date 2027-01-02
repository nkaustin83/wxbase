// A link by mail. With no mail key it is printed where the app runs, and the page says that no mail was sent.
import { mailFrom, mailKey, mails } from "./settings";

export async function sendLink(to: string, subject: string, says: string, link: string) {
  if (!mails) {
    console.log(`\n${subject}, for ${to}. No mail was sent, since this app has no mail key. Open this link:\n  ${link}\n`);
    return;
  }
  // Resend, by its own address, with no package. For another service, change this one call.
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${mailKey}`, "content-type": "application/json" },
    body: JSON.stringify({ from: mailFrom, to: [to], subject, text: `${says}\n\n${link}\n\nIf you did not ask for this, do nothing.` }),
  });
  if (!r.ok) throw new Error(`The mail service said no, with ${r.status}: ${(await r.text()).slice(0, 300)}`);
}
