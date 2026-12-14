import { defineConfig, mergeConfig } from "vitest/config";

import viteConfig from "./vite.config.ts";

const threshold = { lines: 90, functions: 90, branches: 90, statements: 90 };

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: "unit",
            environment: "node",
            include: [
              "src/{shared,features/*/domain,features/*/application}/**/*.test.ts",
              "tools/**/*.test.ts",
            ],
          },
        },
        {
          extends: true,
          test: {
            name: "ui",
            environment: "happy-dom",
            include: ["src/**/presentation/**/*.test.tsx"],
          },
        },
      ],
      coverage: {
        provider: "v8",
        include: [
          "src/features/*/domain/**/*.ts",
          "src/features/*/application/**/*.ts",
          "src/shared/**/*.ts",
        ],
        thresholds: {
          "src/features/*/domain/**": threshold,
          "src/features/*/application/**": threshold,
          "src/shared/**": threshold,
        },
      },
    },
  }),
);
