import { expect, test } from "@playwright/test";

const viewports = [
  { name: "bureau", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

for (const { name, width, height } of viewports) {
  test.describe(`terme des frontières, ${name}`, () => {
    test.use({ viewport: { width, height } });

    test("s'ouvre au clavier, reste dans la fenêtre, Échap rend le focus", async ({
      page,
    }) => {
      await page.goto("./");
      const button = page.getByRole("button", { name: "En savoir plus" });
      const bubble = page.locator(".borders-line [role=status]");
      await expect(bubble).toBeHidden();

      await button.focus();
      await page.keyboard.press("Enter");
      await expect(bubble).toBeVisible();
      await expect(button).toHaveAttribute("aria-expanded", "true");
      const box = await bubble.boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);

      await page.keyboard.press("Escape");
      await expect(bubble).toBeHidden();
      await expect(button).toBeFocused();
    });

    test("un appui ailleurs referme la bulle", async ({ page }) => {
      await page.goto("./");
      await page.getByRole("button", { name: "En savoir plus" }).click();
      const bubble = page.locator(".borders-line [role=status]");
      await expect(bubble).toBeVisible();
      await page.mouse.click(width / 2, height / 3);
      await expect(bubble).toBeHidden();
    });
  });
}
