// Step 2.22: an app's own teller, started. An app that cannot start one gives the page nothing to hear, and the page goes on.
// Before, one that threw took the whole page with it, since these start above every region's own boundary, row S14.
export function listens(what: string, start: () => (() => void) | undefined): () => void {
  try {
    return start() ?? (() => undefined);
  } catch (error) {
    // To the console only, for whoever builds the app: nothing leaves the device, row S10.
    console.error(`[wx] The app could not tell of ${what}.`, error);
    return () => undefined;
  }
}
