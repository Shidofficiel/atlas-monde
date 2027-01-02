import { expect, type Page, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "bureau", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

type Rect = { left: number; top: number; right: number; bottom: number };

async function openMap(page: Page): Promise<void> {
  await page.goto("./");
  await page.locator("path.country").first().waitFor();
  await page.locator("text.country-label").first().waitFor();
}

const labelRects = (page: Page): Promise<Rect[]> =>
  page
    .locator("text.country-label")
    .evaluateAll((texts) => texts.map((t) => t.getBoundingClientRect()));

const overlaps = (a: Rect, b: Rect): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

for (const { name, width, height } of VIEWPORTS) {
  test.describe(`${name} ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    test("la France est nommée et les noms ne se chevauchent pas", async ({
      page,
    }) => {
      await openMap(page);
      await expect(
        page.locator("text.country-label", { hasText: /^France$/ }),
      ).toBeInViewport();
      const rects = await labelRects(page);
      expect(rects.length).toBeGreaterThan(3);
      rects.forEach((rect, i) => {
        for (const other of rects.slice(i + 1)) {
          expect(overlaps(rect, other)).toBe(false);
        }
      });
    });

    test("les noms restent sous le pointeur et hors des lecteurs d'écran", async ({
      page,
    }) => {
      await openMap(page);
      await expect(page.locator(".country-labels")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
      await expect(page.locator("text.country-label").first()).toHaveCSS(
        "pointer-events",
        "none",
      );
    });

    test("après un zoom, le texte garde sa taille et de nouveaux noms apparaissent", async ({
      page,
    }) => {
      await openMap(page);
      const france = page.locator("text.country-label", {
        hasText: /^France$/,
      });
      const namesOf = async () =>
        (
          await page
            .locator("text.country-label")
            .evaluateAll((texts) => texts.map((t) => t.textContent))
        )
          .sort()
          .join("|");
      const namesBefore = await namesOf();
      // Zoomer sur la France : son centre est le point qui reste fixe sous la molette.
      const box = await france.boundingBox();
      const heightBefore = box?.height ?? 0;
      await page.mouse.move(
        (box?.x ?? 0) + (box?.width ?? 0) / 2,
        (box?.y ?? 0) + (box?.height ?? 0) / 2,
      );
      await page.mouse.wheel(0, -600);
      await expect.poll(namesOf).not.toBe(namesBefore);
      const heightAfter = (await france.boundingBox())?.height ?? 0;
      expect(heightAfter).toBeCloseTo(heightBefore, 0);
    });
  });
}
