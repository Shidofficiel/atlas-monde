import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // GitHub Pages sert le dépôt sous /atlas-monde/ : chemins des pages, de /geo et de /data.
  base: "/atlas-monde/",
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        methodologie: resolve(import.meta.dirname, "methodologie.html"),
        credits: resolve(import.meta.dirname, "credits.html"),
      },
    },
  },
  test: {
    environment: "happy-dom",
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
