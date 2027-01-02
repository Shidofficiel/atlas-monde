import { expect, type Page, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "bureau", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

async function openFrance(page: Page): Promise<void> {
  await page.goto("./");
  await page.locator('path[data-iso3="FRA"]').dispatchEvent("click");
  await expect(page.locator("[data-short]")).toBeVisible();
}

for (const { name, width, height } of VIEWPORTS) {
  test.describe(`fiche courte, ${name}`, () => {
    test.use({ viewport: { width, height } });

    test("les chiffres clés sont visibles, les détails repliés mais présents", async ({
      page,
    }) => {
      await openFrance(page);
      await expect(page.locator('[data-figure="sells-top"]')).toBeVisible();
      await expect(page.locator('[data-sentence="specialty"]')).toBeVisible();
      await expect(page.locator("details[data-details]")).not.toHaveAttribute(
        "open",
      );
      await expect(page.locator("[data-fact]")).toHaveCount(15);
      await expect(page.locator('[data-fact="economy.gdp"]')).toBeHidden();

      await page.getByText("Voir les détails et les sources").click();
      const gdp = page.locator('[data-fact="economy.gdp"]');
      await expect(gdp).toBeVisible();
      await expect(gdp.locator("a[data-source]")).toHaveAttribute(
        "href",
        /^https:\/\//,
      );
    });

    test("un mot difficile de la fiche s'explique au clavier", async ({
      page,
    }) => {
      await openFrance(page);
      const term = page
        .locator("[data-short] .term-button", { hasText: "PIB" })
        .first();
      await term.focus();
      await page.keyboard.press("Enter");
      await expect(term).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator(".term-bubble:visible")).toContainText(
        "Produit intérieur brut",
      );
    });
  });
}
