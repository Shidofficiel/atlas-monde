import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

/** Captures du README : la carte et la France avec ses flèches, sur bureau et téléphone. */
const PORT = Number(process.env.SHOTS_PORT ?? 4399);
const BASE = `http://127.0.0.1:${PORT}/atlas-monde/`;
const OUT = "docs/img";
const JPEG_QUALITY = 78;

const SHOTS = [
  { file: "carte-bureau", hash: "", viewport: { width: 1280, height: 800 } },
  {
    file: "france-bureau",
    hash: "#FRA",
    viewport: { width: 1280, height: 800 },
  },
  {
    file: "france-telephone",
    hash: "#FRA",
    viewport: { width: 390, height: 844 },
  },
] as const;

async function waitForServer(): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {
      // Le serveur démarre encore.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${BASE} ne répond pas`);
}

mkdirSync(OUT, { recursive: true });
// Vite directement (pas `npx`) : arrêter ce processus arrête vraiment le serveur.
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    String(PORT),
    "--strictPort",
  ],
  { stdio: "ignore" },
);
try {
  await waitForServer();
  const browser = await chromium.launch();
  for (const { file, hash, viewport } of SHOTS) {
    // Mouvement réduit : la vue est déjà cadrée et les flèches déjà tracées.
    const context = await browser.newContext({
      viewport,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto(`${BASE}${hash}`);
    await page.locator("path.country").first().waitFor();
    if (hash !== "") await page.locator(".flow-hit").first().waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${OUT}/${file}.jpg`,
      type: "jpeg",
      quality: JPEG_QUALITY,
    });
    await context.close();
  }
  await browser.close();
} finally {
  server.kill();
}
