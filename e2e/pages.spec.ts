import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["methodologie.html", "credits.html"];
const VIEWPORTS = [
  { name: "bureau", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

for (const { name, width, height } of VIEWPORTS) {
  test.describe(`pages de texte, ${name}`, () => {
    test.use({ viewport: { width, height } });

    for (const path of PAGES) {
      test(`${path} : sans violation axe et sans défilement horizontal`, async ({
        page,
      }) => {
        await page.goto(path);
        await page.locator("main.page h1").waitFor();

        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  });
}

test("un lien d'ancre mène au mot du lexique", async ({ page }) => {
  await page.goto("methodologie.html#lexique-pib");
  await expect(page.locator("#lexique-pib")).toBeInViewport();
  await expect(page.locator("#lexique-pib")).toHaveText("PIB");
});
