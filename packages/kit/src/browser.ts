// Step 1.48: the mount's kit of checks, the half that needs a page, for Playwright. Each region of the mount is checked
// with a failure planted in it, row S14, and a value kept under an old key is checked to arrive under the app's name, row
// L1. The app wires the base's door for a planted failure, `plant={plantFromUrl()}`, where it runs its checks.
import type { Expect, Page } from "@playwright/test";

/** The mount's own words for a region that stopped. The same as STOPPED_WORDS in @wxbase/shell, checked there. */
export const KIT_STOPPED = { says: "This part stopped working.", again: "Try again" } as const;
/** What a float says while its record is read, and when the app cannot read it. The mount's own words, in floats.tsx. */
const KIT_NOT_OPEN = /^\s*(Opening\.|This app cannot open it\.)\s*$/;

/** What the kit needs of a test runner: Playwright's test, or one extended from it. */
type Test = (name: string, body: (args: { page: Page }) => Promise<void>) => void;

export type MountKit = {
  /** The app's address with these words of a query added, like `break=pane`. An empty query is the app as it opens. */
  url: (query: string) => string;
  /** The app's id, as it gives the mount, and the person's id: kept keys are wx.<app>.<what>.<person>. */
  app: string;
  person: string;
  /** How to open one float: the query of a place that shows one, and the press that opens it. */
  float: { query?: string | undefined; open: (page: Page) => Promise<void> };
  /** The query of a Canvas place with the app's own surface, if the app has one. */
  surface?: string | undefined;
};

const q = (...parts: (string | undefined)[]) => parts.filter(Boolean).join("&");
const stopped = (page: Page, region: string) => page.locator(`[data-stopped="${region}"]`);

/** Defines the kit's checks in the app's own test file. Each name starts with the ledger row it guards. */
export function mountKit(test: Test, expect: Expect, kit: MountKit) {
  /** The region says it stopped, in its own place, with Try again and a way back. It is the only one that stopped. */
  const saysItStopped = async (page: Page, region: string) => {
    const s = stopped(page, region);
    await expect(s, `the ${region} says it stopped`).toBeVisible();
    await expect(s).toContainText(KIT_STOPPED.says);
    await expect(s.getByRole("button", { name: KIT_STOPPED.again, exact: true })).toBeVisible();
    await expect(s.locator("[data-stopped-back]"), "with a way back").toBeVisible();
    await expect(page.locator("[data-stopped]"), "and nothing else stopped").toHaveCount(1);
  };
  const again = async (page: Page, region: string) => {
    await stopped(page, region).getByRole("button", { name: KIT_STOPPED.again, exact: true }).click();
    await expect(stopped(page, region), `Try again draws the ${region} fresh`).toHaveCount(0);
  };
  /** The dock still takes words. On a phone the box is a button that opens a sheet. */
  const askField = async (page: Page) => {
    const opener = page.locator("[data-ask-open]");
    if (await opener.isVisible()) await opener.click();
    const field = page.locator("[data-ask-box] input, [data-ask-sheet] [data-ask-field]").first();
    await expect(field, "the dock takes words").toBeVisible();
    return field;
  };
  const openPane = async (page: Page) => {
    const phone = page.locator("[data-phone-work]");
    await ((await phone.isVisible()) ? phone : page.locator("[data-pane-strip]")).click();
  };

  test("[S14] kit: a stage that stops says so in its place, the dock keeps working, and Try again draws it fresh", async ({ page }) => {
    await page.goto(kit.url("break=stage"));
    await saysItStopped(page, "stage");
    await askField(page);
    await page.keyboard.press("Escape");
    await again(page, "stage");
    // Step 1.101: that the words were gone was all this asked, so a blank stage passed. A place's layout is read, not the
    // stage's own words, since on a phone the glance is inside the stage.
    const drawn = page.locator('[data-region="stage"]').locator("[data-frame-layout], [data-draft]").first();
    await expect(drawn, "the place draws").toBeVisible();
    await expect(drawn, "with words in it").toHaveText(/\S/);
  });

  test("[S14] kit: a pane that stops says so in the pane, the stage keeps working, and Try again draws the work fresh", async ({ page }) => {
    await page.goto(kit.url("break=pane"));
    await openPane(page);
    await saysItStopped(page, "pane");
    await expect(page.locator('[data-region="stage"]')).toBeVisible();
    await again(page, "pane");
    await expect(page.locator("[data-work-pane]"), "the work draws").toBeVisible();
  });

  test("[S14] kit: a float that stops says so in the float, the stage and the dock keep working, and Try again draws it fresh", async ({ page }) => {
    await page.goto(kit.url(q("break=float", kit.float.query)));
    await kit.float.open(page);
    await saysItStopped(page, "float");
    await expect(page.locator('[data-region="stage"]')).toBeVisible();
    await again(page, "float");
    // Step 1.101: a blank float passed too. Its body is what is between its header and its foot.
    const body = page.locator("[data-float], [data-sheet]").locator("[role=dialog] > :not(header):not(footer)").first();
    await expect(body, "the float's own body draws").toBeVisible();
    await expect(body, "with words in it").toHaveText(/\S/);
    await expect(body, "and they are the record's, not that it is still opening or cannot be opened").not.toHaveText(KIT_NOT_OPEN);
    await page.keyboard.press("Escape");
    await askField(page);
  });

  test("[S14] kit: a failure planted in the dock is said in the dock, the stage keeps working, and Try again draws the ask box fresh", async ({ page }) => {
    await page.goto(kit.url("break=dock"));
    await saysItStopped(page, "dock");
    await expect(page.locator('[data-region="stage"]')).toBeVisible();
    await again(page, "dock");
    await askField(page);
  });

  if (kit.surface) {
    const surface = kit.surface;
    test("[S14] kit: the app's own surface that stops says so in its Canvas, the dock keeps working, and Try again draws it fresh", async ({ page }) => {
      await page.goto(kit.url(q("break=surface", surface)));
      await saysItStopped(page, "surface");
      await expect(page.locator('[data-frame-layout="canvas"] [data-stopped="surface"]'), "inside its Canvas").toBeVisible();
      await askField(page);
      await page.keyboard.press("Escape");
      await again(page, "surface");
      await expect(page.locator("[data-wx-canvas]"), "the app's surface draws").toBeVisible();
    });
  }

  test("[L1] kit: a value kept under an old key, wx.<what>.<person>, arrives under the app's name by itself, and the old key goes", async ({ page }) => {
    const words = "Kept under an old key, for the kit";
    const named = `wx.${kit.app}.unsent.${kit.person}`;
    const old = `wx.unsent.${kit.person}`;
    await page.goto(kit.url(""));
    await (await askField(page)).fill(words);
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), named), "the mount keeps words not sent under the app's name").not.toBeNull();
    // As a page from before the keys named the app would have left them.
    await page.evaluate(([from, to]) => {
      const v = localStorage.getItem(from);
      if (v !== null) localStorage.setItem(to, v);
      localStorage.removeItem(from);
    }, [named, old] as const);
    await page.reload();
    await expect(await askField(page), "the words come back from the old key").toHaveValue(words);
    expect(await page.evaluate((k) => localStorage.getItem(k), old), "the old key is gone").toBeNull();
    expect(await page.evaluate((k) => localStorage.getItem(k), named), "and they are kept under the app's name").not.toBeNull();
  });
}
