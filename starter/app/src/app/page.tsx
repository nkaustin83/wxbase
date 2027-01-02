import { redirect } from "next/navigation";
import { whoIsIn } from "@/server/auth";
import { mails } from "@/server/settings";
import { Show } from "@/wx/show";

/** A link that confirms an address ends here, with `confirmed`, and with `error` too when it no longer works. */
export default async function Page({ searchParams }: { searchParams: Promise<{ confirmed?: string; error?: string }> }) {
  const [me, { confirmed, error }] = await Promise.all([whoIsIn(), searchParams]);
  if (!me) redirect(confirmed !== undefined && error !== undefined ? "/sign-in?way=in&failed=link" : "/sign-in");
  return <Show me={me} mails={mails} confirmed={confirmed !== undefined && me.confirmed} />;
}
