import { redirect } from "next/navigation";
import { anyoneYet, whoIsIn } from "@/server/auth";
import { onThisComputer } from "@/server/db";
import { mails, staysHere, ways } from "@/server/settings";
import { SignInForm } from "@/wx/sign-in-form";

export default async function Page({ searchParams }: { searchParams: Promise<{ way?: string; failed?: string; error?: string; changed?: string }> }) {
  if (await whoIsIn()) redirect("/");
  const { way, failed, error, changed } = await searchParams;
  // An app that nobody has an account in yet offers to make one. After that, most people who come have one.
  const first = way === "up" || way === "in" ? way : (await anyoneYet()) ? "in" : "up";
  return <SignInForm key={first} way={first} makers={ways} mails={mails} staysHere={staysHere && onThisComputer} failed={error === "account_not_linked" ? "unconfirmed" : failed === "link" ? "link" : failed !== undefined || error !== undefined ? "failed" : null} changed={changed !== undefined} />;
}
