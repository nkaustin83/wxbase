import { mails } from "@/server/settings";
import { NewPasswordForm } from "@/wx/new-password-form";

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[]; error?: string | string[] }> }) {
  const { token, error } = await searchParams;
  return <NewPasswordForm token={typeof token === "string" && token ? token : null} old={error !== undefined} mails={mails} />;
}
