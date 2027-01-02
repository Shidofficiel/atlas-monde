import { expect, test } from "@playwright/test";

test.describe("téléphone en portrait", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("la carte remplit la hauteur au lieu de laisser de l'océan vide", async ({
    page,
  }) => {
    await page.goto("./");
    await page.locator("path.country").first().waitFor();
    const box = await page.locator("svg.map > g").first().boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(0.5 * 844);
  });

  test("la ligne des frontières tient en deux lignes au plus", async ({
    page,
  }) => {
    await page.goto("./");
    const box = await page
      .getByRole("complementary", { name: "Frontières de la carte" })
      .boundingBox();
    expect(box?.height ?? 0).toBeLessThan(60);
  });
});
