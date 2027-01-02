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
  expect(tabbable).toHaveLength(40);
  expect(tabbable).toEqual(
    expect.arrayContaining(["FRA", "DEU", "SAU", "PER"]),
  );
  await expect(page.locator('path[data-iso3="AUT"]')).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("un clic sur un pays sans fiche affiche un message et n'ouvre pas la fiche", async ({
  page,
}) => {
  await page.locator('path[data-iso3="AUT"]').click({ force: true });
  await expect(page.locator(".toast")).toHaveText(
    "Autriche : pas encore de fiche.",
  );
  await expect(
    page.getByRole("complementary", { name: "Fiche du pays" }),
  ).toBeHidden();
  await expect(page.locator(".toast")).toHaveText("", { timeout: 6000 });
});

test("un pays vérifié dit pourquoi, avec la source", async ({ page }) => {
  const russia = page.locator('path[data-iso3="RUS"]');
  await expect(russia).toHaveAttribute(
    "aria-label",
    "Russie (pas de fiche : pas de chiffres récents du commerce (ONU))",
  );
  // Le centre de la boîte de la Russie (à cheval sur le 180e méridien) tombe sur un autre pays.
  await russia.dispatchEvent("click");
  const toast = page.locator(".toast");
  await expect(toast).toContainText(
    "Russie : pas de fiche. Pas de chiffres du commerce publiés par l'ONU (UN Comtrade) après 2021.",
  );
  await expect(
    toast.getByRole("link", { name: /^Source : UN Comtrade/ }),
  ).toHaveAttribute("href", /^https:\/\/comtradeapi\.un\.org\//);
  await expect(
    page.getByRole("complementary", { name: "Fiche du pays" }),
  ).toBeHidden();
});

test("la légende montre les deux états", async ({ page }) => {
  const legend = page.getByRole("complementary", { name: "Légende" });
  await expect(legend).toContainText("Fiche disponible (40 pays)");
  await expect(legend).toContainText("Pas de fiche");
});
