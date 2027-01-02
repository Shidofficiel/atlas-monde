import { expect, test } from "@playwright/test";
import registry from "../data/sources.json" with { type: "json" };

test("Tab jusqu'à la France, Entrée : le PIB s'affiche avec sa source", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("path.country").first().waitFor();

  const MAX_TABS = 45;
  let found = false;
  for (let i = 0; i < MAX_TABS && !found; i++) {
    await page.keyboard.press("Tab");
    found = await page.evaluate(
      () => document.activeElement?.getAttribute("data-iso3") === "FRA",
    );
  }
  expect(found, "la France doit être atteignable au clavier").toBe(true);
  await page.keyboard.press("Enter");

  await expect(page.locator("[data-short]")).toBeVisible();
  await page.getByText("Voir les détails et les sources").click();
  const gdp = page.locator('[data-fact="economy.gdp"]');
  await expect(gdp).toBeVisible();
  await expect(gdp).toContainText("PIB");
  await expect(gdp.locator("[data-value]")).toContainText(/\d/);
  const source = gdp.locator("a[data-source]");
  await expect(source).toHaveAttribute("href", /^https:\/\//);
  await expect(gdp.locator("[data-ref-year]")).toHaveText(/^\d{4}$/);
});

test("les pages Méthodologie et Crédits sont liées à la carte", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("link", { name: "Méthodologie" }).click();
  await expect(page).toHaveURL(/\/atlas-monde\/methodologie\.html$/);
  await expect(
    page.getByRole("heading", { name: "Méthodologie" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Crédits" }).first().click();
  await expect(page).toHaveURL(/\/atlas-monde\/credits\.html$/);
  await expect(page.locator("[data-source-id]")).toHaveCount(
    registry.sources.length,
  );
  await page.getByRole("link", { name: "Carte" }).click();
  await expect(page).toHaveURL(/\/atlas-monde\/$/);
  await expect(page.locator("path.country").first()).toBeAttached();
});
