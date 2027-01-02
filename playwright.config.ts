import { defineConfig } from "@playwright/test";

// `E2E_PORT` libère le port quand plusieurs copies de travail lancent les tests en même temps.
const PORT = Number(process.env.E2E_PORT ?? 4173);

// Le test tourne sur le build de production (`npm run build`), servi sous le même `base` que GitHub Pages.
export default defineConfig({
  testDir: "e2e",
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/atlas-monde/`,
    reuseExistingServer: false,
  },
  use: { baseURL: `http://localhost:${PORT}/atlas-monde/` },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
