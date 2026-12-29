import { Show } from "@/wx/show";
// Your own. Ask for the person the way your old pages do, and send one who is not signed in where they do.
import { whoIsIn } from "@/lib/session";

export default async function WxPage() {
  const user = await whoIsIn();
  return <Show id={user.id} name={user.name} />;
}
