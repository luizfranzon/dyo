import { existsSync, readdirSync } from "node:fs";

import { defineConfig } from "oxlint";

import { buildBoundaryOverrides } from "./tools/boundary-overrides.ts";

const featuresDir = new URL("./src/features/", import.meta.url);

const slices = existsSync(featuresDir)
  ? readdirSync(featuresDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  : [];

export default defineConfig({
  categories: { correctness: "error", suspicious: "error" },
  plugins: ["typescript", "import", "unicorn", "vitest"],
  ignorePatterns: ["src-tauri/**", "dist/**", "coverage/**"],
  rules: { "import/no-unassigned-import": ["error", { allow: ["**/*.css"] }] },
  overrides: buildBoundaryOverrides(slices),
});
