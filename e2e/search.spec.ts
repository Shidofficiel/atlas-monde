import { expect, type Page, test } from "@playwright/test";

const card = (page: Page) =>
  page.getByRole("complementary", { name: "Fiche du pays" });

async function openMap(page: Page, hash = ""): Promise<void> {
  await page.goto(`./${hash}`);
  await page.locator("path.country").first().waitFor();
}

const searchBox = (page: Page) =>
  page.getByRole("combobox", { name: "Chercher un pays" });

test.describe("recherche au clavier (bureau)", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("« fra », flèche bas, Entrée : la fiche de la France s'ouvre et l'adresse porte #FRA", async ({
    page,
  }) => {
    await openMap(page);
    await searchBox(page).fill("fra");
    await expect(page.getByRole("option", { name: /^France/ })).toContainText(
      "Fiche",
    );
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(card(page)).toBeVisible();
    await expect(
      card(page).getByRole("heading", { name: "France" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/#FRA$/);
  });

  test("les accents ne comptent pas, et un pays sans fiche est marqué", async ({
    page,
  }) => {
    await openMap(page);
    await searchBox(page).fill("cote d'ivoire");
    await expect(
      page.getByRole("option", { name: /^Côte d'Ivoire Pas de fiche$/ }),
    ).toBeVisible();
  });

  test("choisir l'Allemagne affiche le message et n'ouvre aucune fiche", async ({
    page,
  }) => {
    await openMap(page);
    await searchBox(page).fill("allemagne");
    await page.keyboard.press("Enter");
    await expect(page.locator(".toast")).toHaveText(
      "Pas encore de données pour Allemagne",
    );
    await expect(card(page)).toBeHidden();
    await expect(page).not.toHaveURL(/#/);
  });

  test("Échap ferme la liste", async ({ page }) => {
    await openMap(page);
    await searchBox(page).fill("a");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
  });
});

test.describe("lien direct", () => {
  test("#JPN ouvre la fiche du Japon au chargement", async ({ page }) => {
    await openMap(page, "#JPN");
    await expect(
      card(page).getByRole("heading", { name: "Japon" }),
    ).toBeVisible();
  });

  test("un hash invalide est ignoré sans erreur", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await openMap(page, "#XXX");
    await expect(card(page)).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("le bouton retour revient au pays précédent, puis à la carte seule", async ({
    page,
  }) => {
    await openMap(page, "#FRA");
    await searchBox(page).fill("japon");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#JPN$/);
    await page.goBack();
    await expect(
      card(page).getByRole("heading", { name: "France" }),
    ).toBeVisible();
    await page.goBack();
    await expect(card(page)).toBeHidden();
  });
});

test.describe("recherche sur mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("la loupe déplie le champ, le choix ouvre la fiche et replie le champ", async ({
    page,
  }) => {
    await openMap(page);
    await expect(searchBox(page)).toBeHidden();
    await page.getByRole("button", { name: "Chercher un pays" }).click();
    await expect(searchBox(page)).toBeFocused();
    await searchBox(page).fill("japon");
    await page.getByRole("option", { name: /^Japon/ }).click();
    await expect(
      card(page).getByRole("heading", { name: "Japon" }),
    ).toBeVisible();
    await expect(searchBox(page)).toBeHidden();
  });
});
