import { defineConfig } from "@playwright/test";

const PORT = 4173;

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
