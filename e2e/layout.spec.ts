import { expect, type Page, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "bureau", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

async function openMap(page: Page): Promise<void> {
  await page.goto("./");
  await page.locator("path.country").first().waitFor();
}

for (const { name, width, height } of VIEWPORTS) {
  test.describe(`${name} ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    test("le SVG de la carte couvre au moins 95 % de la fenêtre", async ({
      page,
    }) => {
      await openMap(page);
      const box = await page.locator("svg.map").boundingBox();
      expect(box).not.toBeNull();
      expect((box?.width ?? 0) * (box?.height ?? 0)).toBeGreaterThanOrEqual(
        0.95 * width * height,
      );
    });

    test("la page ne défile pas et la ligne des frontières reste visible", async ({
      page,
    }) => {
      await openMap(page);
      const scrolls = await page.evaluate(
        () =>
          document.documentElement.scrollHeight >
            document.documentElement.clientHeight ||
          document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
      );
      expect(scrolls).toBe(false);
      await expect(
        page.getByRole("complementary", { name: "Frontières de la carte" }),
      ).toBeInViewport();
    });

    test("choisir un pays ouvre la fiche, Fermer la ferme et rend le focus au pays", async ({
      page,
    }) => {
      await openMap(page);
      await page.locator('path[data-iso3="FRA"]').focus();
      await page.keyboard.press("Enter");
      const card = page.getByRole("complementary", { name: "Fiche du pays" });
      await expect(card.getByRole("heading", { level: 2 })).toHaveText(
        "France",
      );
      const cardBox = await card.boundingBox();
      if (width < 720) expect(cardBox?.y).toBeGreaterThan(height / 2);
      else expect(cardBox?.x).toBeGreaterThan(width / 2);

      await card.getByRole("button", { name: "Fermer" }).click();
      await expect(card).toBeHidden();
      await expect(page.locator('path[data-iso3="FRA"]')).toBeFocused();
    });
  });
}

test("la ligne des frontières ouvre le texte complet", async ({ page }) => {
  await openMap(page);
  const note = page.getByRole("complementary", {
    name: "Frontières de la carte",
  });
  await note.getByRole("button", { name: "En savoir plus" }).click();
  await expect(note).toContainText("Cachemire");
  await page.keyboard.press("Escape");
  await expect(note.getByText(/Cachemire/)).toBeHidden();
});

test.describe("prefers-reduced-motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("la fiche s'ouvre sans aucune animation", async ({ page }) => {
    await openMap(page);
    await page.locator('path[data-iso3="FRA"]').focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("complementary", { name: "Fiche du pays" }),
    ).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});
