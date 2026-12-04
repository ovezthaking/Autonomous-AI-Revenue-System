import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.{test,spec}.{ts,tsx}",
        "src/test/**",
        "src/lib/api/types.ts",
        "src/lib/api.ts",
        "src/lib/utils.ts",
        "src/app/p/[slug]/cancel/page.tsx",
        "src/app/p/[slug]/success/page.tsx",
        "src/**/index.ts",
      ],
    },
  },
});
