import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "bureau", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

async function openMap(page: Page): Promise<void> {
  await page.goto("./");
  await page.locator("path.country").first().waitFor();
}

async function openFrance(page: Page): Promise<void> {
  await openMap(page);
  await page.locator('path[data-iso3="FRA"]').dispatchEvent("click");
  await expect(page.locator("[data-short]")).toBeVisible();
  // Axe mesure le contraste d'après l'opacité du moment : on attend la fin du fondu d'entrée de la fiche.
  await page
    .locator(".card")
    .evaluate((card) =>
      Promise.all(card.getAnimations().map((a) => a.finished)),
    );
}

/** Lance axe sur la page telle qu'elle est et échoue avec la liste lisible des violations. */
async function expectNoViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const report = violations.map(
    (v) =>
      `${v.id} (${v.impact}) : ${v.help}\n${v.nodes.map((n) => `  ${n.target.join(" ")}`).join("\n")}`,
  );
  expect(report, report.join("\n")).toEqual([]);
}

/** Chaque état de l'application qu'axe doit voir. */
const STATES: { name: string; reach: (page: Page) => Promise<void> }[] = [
  { name: "la carte", reach: openMap },
  { name: "la fiche ouverte", reach: openFrance },
  {
    name: "la fiche ouverte avec ses détails",
    reach: async (page) => {
      await openFrance(page);
      await page.getByText("Voir les détails et les sources").click();
      await expect(page.locator('[data-fact="economy.gdp"]')).toBeVisible();
    },
  },
  {
    name: "le terme des frontières ouvert",
    reach: async (page) => {
      await openMap(page);
      await page.getByRole("button", { name: "En savoir plus" }).click();
      await expect(page.locator(".borders-line .term-bubble")).toBeVisible();
    },
  },
  {
    name: "un terme de la fiche ouvert",
    reach: async (page) => {
      await openFrance(page);
      await page
        .locator("[data-short] .term-button", { hasText: "PIB" })
        .first()
        .click();
      await expect(page.locator(".term-bubble:visible")).toBeVisible();
    },
  },
  {
    name: "la recherche ouverte",
    reach: async (page) => {
      await openMap(page);
      const searchBox = page.getByRole("combobox", {
        name: "Chercher un pays",
      });
      // Sur mobile le champ est replié derrière la loupe.
      if (!(await searchBox.isVisible())) {
        await page.getByRole("button", { name: "Chercher un pays" }).click();
      }
      await searchBox.fill("a");
      await expect(page.getByRole("option").first()).toBeVisible();
    },
  },
  {
    name: "la légende des flèches ouverte",
    reach: async (page) => {
      await openFrance(page);
      const legend = page.locator(".flows-legend");
      await expect(legend).toBeVisible();
      if ((await legend.getAttribute("open")) === null) {
        await legend.locator("summary").click();
      }
      await expect(legend.locator(".flows-legend-body")).toBeVisible();
    },
  },
];

for (const { name, width, height } of VIEWPORTS) {
  test.describe(`accessibilité (axe), ${name}`, () => {
    test.use({ viewport: { width, height } });

    for (const { name: state, reach } of STATES) {
      test(`${state} : aucune violation`, async ({ page }) => {
        await reach(page);
        await expectNoViolations(page);
      });
    }
  });
}
