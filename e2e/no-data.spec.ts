import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await page.locator("path.country").first().waitFor();
});

test("seuls les pays avec fiche sont dans l'ordre de tabulation", async ({
  page,
}) => {
  const tabbable = await page
    .locator('path.country:not([tabindex="-1"])')
    .evaluateAll((paths) => paths.map((p) => p.getAttribute("data-iso3")));
  expect(tabbable.sort()).toEqual(
    [
      "BRA",
      "CHE",
      "CHN",
      "FRA",
      "IND",
      "JPN",
      "MAR",
      "SAU",
      "USA",
      "ZAF",
    ].sort(),
  );
  await expect(page.locator('path[data-iso3="DEU"]')).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("un clic sur un pays sans fiche affiche un message et n'ouvre pas la fiche", async ({
  page,
}) => {
  await page.locator('path[data-iso3="DEU"]').click({ force: true });
  await expect(page.locator(".toast")).toHaveText(
    "Pas encore de données pour Allemagne",
  );
  await expect(
    page.getByRole("complementary", { name: "Fiche du pays" }),
  ).toBeHidden();
  await expect(page.locator(".toast")).toHaveText("", { timeout: 6000 });
});

test("la légende montre les deux états", async ({ page }) => {
  const legend = page.getByRole("complementary", { name: "Légende" });
  await expect(legend).toContainText("Fiche disponible");
  await expect(legend).toContainText("Pas de fiche");
});
