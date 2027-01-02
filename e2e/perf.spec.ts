import { expect, type Page, test } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 800 } });

/** Ce que le navigateur dessine, relevé au même instant qu'un geste de zoom sur la carte. */
type Look = {
  moving: boolean;
  noDataFill: string;
  noDataDash: string;
  glow: string;
  pulse: string;
};

async function openWithArrows(page: Page): Promise<void> {
  await page.goto("./");
  await page
    .locator('path[data-iso3="FRA"][data-has-profile="true"]')
    .waitFor();
  await page.locator('path[data-iso3="FRA"]').dispatchEvent("click");
  await expect(page.locator(".flow-hit")).toHaveCount(5);
  // Le zoom qui cadre les flèches démarre à l'image suivante : sans cette attente, un test qui
  // vérifie « la carte est au repos » le ferait avant que ce geste n'ait commencé.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
}

/** Un cran de molette sur la carte, puis le dessin relevé dans la même tâche (le geste dure 150 ms de plus). */
const lookDuringWheel = (page: Page): Promise<Look> =>
  page.evaluate(() => {
    const svg = document.querySelector("svg.map");
    svg?.dispatchEvent(
      new WheelEvent("wheel", {
        deltaY: -120,
        bubbles: true,
        cancelable: true,
      }),
    );
    const style = (selector: string) => {
      const node = document.querySelector(selector);
      if (!node) throw new Error(`${selector} manquant`);
      return getComputedStyle(node);
    };
    return {
      moving: svg?.hasAttribute("data-moving") ?? false,
      noDataFill: style('.country[data-has-profile="false"]').fill,
      noDataDash: style('.country[data-has-profile="false"]').strokeDasharray,
      glow: style(".country-glow").visibility,
      pulse: style(".flow-pulse").visibility,
    };
  });

test("pendant un geste la carte est allégée, à la fin elle revient entière", async ({
  page,
}) => {
  await openWithArrows(page);
  const svg = page.locator("svg.map");
  await expect(svg).not.toHaveAttribute("data-moving", /.*/);
  const rest = await page.evaluate(() => {
    const country = document.querySelector(
      '.country[data-has-profile="false"]',
    );
    return country ? getComputedStyle(country).fill : "";
  });
  expect(rest).toContain("url(");

  const moving = await lookDuringWheel(page);
  expect(moving.moving).toBe(true);
  // Le pays sans fiche garde une teinte à part (pas de motif) et perd ses pointillés ; halos et impulsions se taisent.
  expect(moving.noDataFill).not.toContain("url(");
  expect(moving.noDataDash).toBe("none");
  expect(moving.glow).toBe("hidden");
  expect(moving.pulse).toBe("hidden");

  await expect(svg).not.toHaveAttribute("data-moving", /.*/);
  const settled = await page.evaluate(() => {
    const country = document.querySelector(
      '.country[data-has-profile="false"]',
    );
    const glow = document.querySelector(".country-glow");
    const pulse = document.querySelector(".flow-pulse");
    return {
      fill: country ? getComputedStyle(country).fill : "",
      glow: glow ? getComputedStyle(glow).visibility : "",
      pulse: pulse ? getComputedStyle(pulse).visibility : "",
    };
  });
  expect(settled.fill).toContain("url(");
  expect(settled).toMatchObject({ glow: "visible", pulse: "visible" });
});

test("l'impulsion des flèches avance par pas : elle ne redessine pas la carte à chaque image", async ({
  page,
}) => {
  await openWithArrows(page);
  const timing = await page
    .locator(".flow-pulse")
    .first()
    .evaluate((pulse) => getComputedStyle(pulse).animationTimingFunction);
  expect(timing).toContain("steps(");
});

test("un geste sous un processeur ralenti 4 fois ne bloque jamais la page longtemps", async ({
  page,
}) => {
  await openWithArrows(page);
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.evaluate(() => {
    const longest: number[] = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) longest.push(entry.duration);
    }).observe({ entryTypes: ["longtask"] });
    Object.assign(window, { longestTasks: longest });
  });

  await page.mouse.move(640, 400);
  for (let step = 0; step < 20; step++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(16);
  }
  await page.mouse.down();
  for (let step = 0; step < 40; step++) {
    await page.mouse.move(640 + step * 6, 400 + step * 2);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(400);

  const longest = await page.evaluate(() =>
    Math.max(0, ...(Reflect.get(window, "longestTasks") as number[])),
  );
  // Marge large : le geste mesuré tourne sous 150 ms par tâche. Un retour du travail par image échouerait ici.
  expect(longest).toBeLessThan(1000);
});
