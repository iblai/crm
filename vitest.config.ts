import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    // `.ts` tests run in Node; `.tsx` tests render, in jsdom, through the render helper.
    projects: [
      { extends: true, test: { name: "node", include: ["__tests__/**/*.test.ts"] } },
      {
        extends: true,
        // The inlined SDK's sourcemaps point outside its package; Vite warns once per file.
        logLevel: "error",
        test: {
          name: "jsdom",
          include: ["__tests__/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: ["./__tests__/utils/render.tsx"],
          // A 1 s dialog test runs ~4× slower in the full coverage run; 5 s cut them off mid-click.
          testTimeout: 15_000,
          // Through Vite, not Node: the SDK imports `next/navigation` without the `.js` Node
          // needs, and only Vite-loaded modules see the render helper's stubs.
          server: { deps: { inline: [/@iblai\//] } },
        },
      },
    ],
    coverage: {
      provider: "v8",
      // All app code, so a touched file is never 0 % by omission (scripts/check-test-coverage.sh).
      include: [
        "{app,components,lib,hooks,providers,store,i18n}/**/*.{ts,tsx}",
        "proxy.ts",
        "next.config.ts",
      ],
      exclude: ["**/*.d.ts", "components/ui/**", "__tests__/**"],
      reporter: ["text-summary", "json"],
    },
  },
});
