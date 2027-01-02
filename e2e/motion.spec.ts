import { expect, type Page, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "bureau", width: 1280, height: 800 },
  { name: "grand écran", width: 1920, height: 1080 },
  { name: "mobile", width: 390, height: 844 },
];
const COUNTRIES = ["CHN", "FRA", "SAU", "JPN", "USA", "ZAF", "MAR"];

/** La vue de la carte ; la carte entière n'écrit aucune transformation. */
const layerTransform = async (page: Page): Promise<string> =>
  (await page.locator("svg.map > g").first().getAttribute("transform")) ??
  "translate(0,0) scale(1)";

/** Attend que la vue parte de `from`, puis qu'elle ne bouge plus pendant 150 ms. */
async function settleFrom(page: Page, from: string): Promise<void> {
  await expect.poll(() => layerTransform(page)).not.toBe(from);
  let previous = await layerTransform(page);
  for (let stable = 0; stable < 3; ) {
    await page.waitForTimeout(50);
    const current = await layerTransform(page);
    stable = current === previous ? stable + 1 : 0;
    previous = current;
  }
}

async function open(page: Page, iso3: string): Promise<void> {
  await page.goto("./");
  await page.locator(`path[data-iso3="${iso3}"]`).dispatchEvent("click");
  await expect(page.locator(".flow-hit")).toHaveCount(5);
}

/** Ce que la fiche et la barre du haut laissent voir, en pixels d'écran. */
async function freeArea(page: Page) {
  const viewport = page.viewportSize();
  const card = await page.locator(".card").boundingBox();
  const topbar = await page.locator(".topbar").boundingBox();
  const controls = await page.locator(".map-controls").boundingBox();
  if (!viewport || !card || !topbar || !controls) {
    throw new Error("mesures manquantes");
  }
  const isPanel = card.width > 0.9 * viewport.width;
  return {
    top: topbar.y + topbar.height,
    left: controls.x + controls.width,
    right: isPanel ? viewport.width : card.x,
    bottom: isPanel ? card.y : viewport.height,
  };
}

const boxes = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((items) =>
    items.map((item) => {
      const { left, top, right, bottom } = item.getBoundingClientRect();
      return { left, top, right, bottom };
    }),
  );

for (const { name, width, height } of VIEWPORTS) {
  test.describe(`mouvement, ${name}`, () => {
    test.use({ viewport: { width, height } });

    for (const iso3 of COUNTRIES) {
      test(`${iso3} : le zoom garde les 5 flèches hors de la fiche et de la barre`, async ({
        page,
      }) => {
        await page.goto("./");
        await page.locator("path.country").first().waitFor();
        const home = await layerTransform(page);
        await open(page, iso3);
        await settleFrom(page, home);
        const free = await freeArea(page);
        const shapes = [
          ...(await boxes(page, ".flow-line")),
          ...(await boxes(page, ".flow-head")),
        ];
        for (const box of shapes) {
          expect(box.left).toBeGreaterThanOrEqual(free.left);
          expect(box.right).toBeLessThanOrEqual(free.right);
          expect(box.bottom).toBeLessThanOrEqual(free.bottom);
          expect(box.top).toBeGreaterThanOrEqual(free.top);
        }
      });
    }

    test("Échap ramène la carte entière", async ({ page }) => {
      await page.goto("./");
      await page.locator("path.country").first().waitFor();
      const home = await layerTransform(page);
      await open(page, "FRA");
      await settleFrom(page, home);
      const framed = await layerTransform(page);
      await page.locator(".card-close").focus();
      await page.keyboard.press("Escape");
      await settleFrom(page, framed);
      expect(await layerTransform(page)).toBe(home);
    });

    test("la bascule Ventes / Achats se voit sans faire défiler la fiche", async ({
      page,
    }) => {
      await open(page, "FRA");
      for (const flow of ["sells", "buys"]) {
        const box = await page
          .locator(`button[data-flow="${flow}"]`)
          .boundingBox();
        expect(box).not.toBeNull();
        expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
        expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
      }
      expect(
        await page.locator(".card-body").evaluate((body) => body.scrollTop),
      ).toBe(0);
      await page.locator('button[data-flow="buys"]').click();
      await expect(page.locator(".flow").first()).toHaveAttribute(
        "data-flow",
        "buys",
      );
    });
  });
}

test("les flèches se dessinent puis leur masque disparaît", async ({
  page,
}) => {
  await open(page, "FRA");
  await expect(page.locator(".flow-reveal")).toHaveCount(5);
  await expect(page.locator(".flow-reveal")).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator(".flow-line")).toHaveCount(5);
  await expect(page.locator("mask")).toHaveCount(0);
});

test("avec « réduire les animations », le zoom est immédiat et plus rien n'est animé", async ({
  browser,
}) => {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  await page.goto("./");
  await page.locator("path.country").first().waitFor();
  const home = await layerTransform(page);
  await page.locator('path[data-iso3="FRA"]').dispatchEvent("click");
  await expect(page.locator(".flow-hit")).toHaveCount(5);
  // Aucune attente de fin de zoom : la vue a déjà changé.
  expect(await layerTransform(page)).not.toBe(home);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(page.locator(".flow-reveal")).toHaveCount(0);
  await expect(page.locator(".motion-toggle")).toBeDisabled();
  await expect(page.locator(".motion-toggle")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await context.close();
});

test("le bouton « animations réduites » coupe le mouvement et se souvient du choix", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("path.country").first().waitFor();
  const toggle = page.locator(".motion-toggle");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.locator('path[data-iso3="FRA"]').dispatchEvent("click");
  await expect(page.locator(".flow-hit")).toHaveCount(5);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(page.locator(".flow-pulse").first()).toHaveCSS(
    "display",
    "none",
  );
  await page.reload();
  await page.locator("path.country").first().waitFor();
  await expect(page.locator(".motion-toggle")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
