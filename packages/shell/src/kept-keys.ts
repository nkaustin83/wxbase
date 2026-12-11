// Step 1.45, row L1: what the mount keeps for each person names the app. Nate's pick on wx-lift, and planning's first
// call in docs/build/mount-shape.md: "Storage keys name the app, now. wx.settings.ana becomes wx.<app>.settings.ana. A
// value kept under an old key moves once, by itself." So two apps on one device never read each other's. Nothing here
// talks to a network, row S10.
import type { KeyStore } from "./settings";

const WX = "wx.";

/**
 * The keys name the app, from step 1.46. Step 1.45 moved the code with the keys as they were, so the 36 spec files
 * proved the lift unchanged. Nate's answer on keys-specs, Dec 8: "Yes, in step 1.46: those seven read the new key names,
 * and nothing else in them changes". Nine files, as planning counted, with the reads that checked an old key was empty.
 */
export const KEYS_NAME_THE_APP = true;

/** The key a base store names, under one app: wx.settings.ana is wx.demo.settings.ana for the app demo. */
export const appKey = (app: string, key: string): string => (key.startsWith(WX) ? `${WX}${app}.${key.slice(WX.length)}` : key);

/** A store for one app. own: a key the browser names, as in a storage event, in the base's own words, or null. */
export type AppStore = KeyStore & { own(key: string | null): string | null };

/**
 * One app's store over the device's. The base's stores name their keys as before, wx.<what>.<person>, and this keeps
 * each under the app's name, wx.<app>.<what>.<person>. A value under the old key moves the first time it is read, and
 * the old key goes. The move removes it, so an old key found later was written after the move, by a page from before
 * step 1.45. It is the newer value, so it moves too. A key that is not the base's passes through as it is.
 */
export function appStore(store: KeyStore, app: string, named: boolean = KEYS_NAME_THE_APP): AppStore {
  if (!named)
    return {
      getItem: (key) => store.getItem(key),
      setItem: (key, value) => store.setItem(key, value),
      removeItem: (key) => store.removeItem(key),
      own: (key) => (key?.startsWith(WX) ? key : null),
    };
  const move = (key: string) => {
    const named = appKey(app, key);
    if (named === key) return;
    const old = store.getItem(key);
    if (old === null) return;
    store.setItem(named, old);
    store.removeItem(key);
  };
  const mine = `${WX}${app}.`;
  return {
    getItem(key) {
      move(key);
      return store.getItem(appKey(app, key));
    },
    setItem(key, value) {
      store.setItem(appKey(app, key), value);
      // An old value left behind would move over this one the next time it is read.
      if (appKey(app, key) !== key) store.removeItem(key);
    },
    removeItem(key) {
      store.removeItem(appKey(app, key));
      store.removeItem(key);
    },
    own: (key) => (key?.startsWith(mine) ? `${WX}${key.slice(mine.length)}` : null),
  };
}
