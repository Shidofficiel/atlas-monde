import { expect, type Page, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "bureau", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

async function open(page: Page, iso3: string): Promise<void> {
  await page.goto("./");
  await page.locator(`path[data-iso3="${iso3}"]`).dispatchEvent("click");
  await expect(page.locator(".flow-hit")).toHaveCount(5);
}

const partners = (page: Page): Promise<(string | null)[]> =>
  page
    .locator(".flow-hit")
    .evaluateAll((hits) => hits.map((h) => h.getAttribute("data-partner")));

for (const { name, width, height } of VIEWPORTS) {
  test.describe(`flèches, ${name}`, () => {
    test.use({ viewport: { width, height } });

    test("la France vend à ses 5 premiers clients, puis achète à ses fournisseurs", async ({
      page,
    }) => {
      await open(page, "FRA");
      expect(await partners(page)).toEqual(["DEU", "USA", "ITA", "ESP", "BEL"]);
      await expect(page.locator(".flows-legend")).toContainText(
        "couvrent 44,4 % de ses ventes de produits à l'étranger",
      );
      await page.locator('button[data-flow="buys"]').click();
      expect(await partners(page)).toEqual(["DEU", "CHN", "USA", "ITA", "ESP"]);
      await expect(page.locator(".flows-legend")).toContainText(
        "de ses achats de produits à l'étranger",
      );
    });

    test("l'Arabie saoudite : la moitié des ventes sans lieu précis n'a pas de flèche", async ({
      page,
    }) => {
      await open(page, "SAU");
      const chip = page.locator("[data-reason='unlocated']", {
        hasText: "Other Asia",
      });
      await expect(chip).toContainText("49,6 %");
      expect(await partners(page)).not.toContain("490");
      await expect(page.locator(".flows-legend")).toContainText(
        "couvrent 16,3 % de ses ventes de produits à l'étranger",
      );
    });

    test("chaque flèche se focalise au clavier et montre son infobulle complète", async ({
      page,
    }) => {
      await open(page, "CHN");
      const first = page.locator(".flow-hit").first();
      await first.focus();
      const tooltip = page.locator(".flow-tooltip");
      await expect(tooltip).toBeVisible();
      await expect(tooltip).toContainText("Client : États-Unis");
      await expect(tooltip).toContainText("11,2 %");
      await expect(tooltip).toContainText("milliards de dollars US");
      await expect(tooltip).toContainText("UN Comtrade, 2025");
      await expect(tooltip).toContainText("Fiabilité");
      await expect(first).toHaveAttribute(
        "aria-label",
        /États-Unis.*UN Comtrade/,
      );
      await page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();
    });

    test("les flèches sont dans la fenêtre et au-dessous des noms", async ({
      page,
    }) => {
      await open(page, "FRA");
      const fits = await page.locator(".flow-line").evaluateAll((lines) =>
        lines.map((line) => {
          const box = line.getBoundingClientRect();
          return box.width > 0 && box.right > 0 && box.left < innerWidth;
        }),
      );
      expect(fits.every(Boolean)).toBe(true);
      const order = await page
        .locator("svg.map > g > g")
        .evaluateAll((layers) => layers.map((l) => l.getAttribute("class")));
      expect(order).toEqual(["countries", "flows", "country-labels"]);
    });
  });
}

test("avec « réduire les animations », les points de défilement n'existent pas", async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("./");
  await page.locator('path[data-iso3="FRA"]').dispatchEvent("click");
  await expect(page.locator(".flow-hit")).toHaveCount(5);
  await expect(page.locator(".flow-pulse").first()).toHaveCSS(
    "display",
    "none",
  );
  await context.close();
});

test("sans réduction des animations, les points avancent le long de la flèche", async ({
  page,
}) => {
  await open(page, "FRA");
  const name = await page
    .locator(".flow-pulse")
    .first()
    .evaluate((pulse) => getComputedStyle(pulse).animationName);
  expect(name).toBe("flow-forward");
});
