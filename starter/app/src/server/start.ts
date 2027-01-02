import { ready } from "./auth";
import { missing } from "./db";
import { notReady, notReadySays } from "./settings";

/** Stops an app that is not ready for the web, and makes the tables of one that is. */
export async function start() {
  const no = notReady(missing());
  if (no.length) {
    console.error(notReadySays(no));
    process.exit(1);
  }
  await ready();
}
