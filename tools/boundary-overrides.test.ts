import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildBoundaryOverrides } from "./boundary-overrides.ts";

const VIOLATIONS: [string, string][] = [
  ["src/features/island/domain/a.ts", "../application/x"],
  ["src/features/island/domain/b.ts", "../infrastructure/x"],
  ["src/features/island/domain/c.ts", "../presentation/x"],
  ["src/features/island/domain/d.ts", "../../media/domain/x"],
  ["src/features/island/domain/e.ts", "@app/config"],
  ["src/features/island/domain/f.ts", "solid-js"],
  ["src/features/island/domain/g.ts", "@tauri-apps/api/window"],
  ["src/features/island/domain/h.ts", "valibot"],
  ["src/features/island/domain/nested/i.ts", "../../application/x"],
  ["src/features/island/application/a.ts", "../infrastructure/x"],
  ["src/features/island/application/b.ts", "../presentation/x"],
  ["src/features/island/application/c.ts", "../../media/application/x"],
  ["src/features/island/application/d.ts", "../../../app/config"],
  ["src/features/island/application/e.ts", "solid-js/web"],
  ["src/features/island/application/f.ts", "@tauri-apps/api/core"],
  ["src/features/island/application/g.ts", "valibot"],
  ["src/features/island/infrastructure/a.ts", "../presentation/x"],
  ["src/features/island/infrastructure/b.ts", "../../../features/media/domain/x"],
  ["src/features/island/infrastructure/c.ts", "@app/config"],
  ["src/features/island/infrastructure/d.ts", "solid-js"],
  ["src/features/island/presentation/a.ts", "../infrastructure/x"],
  ["src/features/island/presentation/b.ts", "../../media/domain/x"],
  ["src/features/island/presentation/c.ts", "@app/config"],
  ["src/features/island/presentation/d.ts", "@tauri-apps/api/core"],
  ["src/features/media/domain/a.ts", "../../island/domain/x"],
  ["src/shared/kernel/a.ts", "../../features/media/domain/x"],
  ["src/shared/kernel/b.ts", "@app/config"],
  ["src/shared/kernel/c.ts", "solid-js"],
  ["src/shared/kernel/d.ts", "@tauri-apps/api/core"],
  ["src/shared/kernel/e.ts", "valibot"],
];

const ALLOWED: [string, string][] = [
  ["src/features/island/domain/ok.ts", "@shared/activity/activity"],
  ["src/features/island/application/ok.ts", "../domain/x"],
  ["src/features/island/infrastructure/ok.ts", "@tauri-apps/api/window"],
  ["src/features/island/presentation/ok.ts", "solid-js"],
  ["src/features/media/infrastructure/ok.ts", "valibot"],
  ["src/features/media/domain/ok.ts", "./media-session"],
  ["src/shared/time/ok.ts", "../kernel/brand"],
  ["src/app/ok.ts", "../features/media/infrastructure/x"],
];

let root: string;

const restrictedFiles = (): string[] => {
  const require = createRequire(import.meta.url);
  const bin = join(dirname(require.resolve("oxlint/package.json")), "bin", "oxlint");
  const { stdout } = spawnSync(
    process.execPath,
    [bin, "--format=json", "-c", ".oxlintrc.json", "src"],
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  const report = JSON.parse(stdout) as { diagnostics: { code: string; filename: string }[] };

  return report.diagnostics
    .filter((diagnostic) => diagnostic.code.includes("no-restricted-imports"))
    .map((diagnostic) => diagnostic.filename.replaceAll("\\", "/"));
};

describe("buildBoundaryOverrides", () => {
  let flagged: string[];

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "dyo-boundaries-"));

    for (const [file, specifier] of [...VIOLATIONS, ...ALLOWED]) {
      mkdirSync(join(root, dirname(file)), { recursive: true });
      writeFileSync(join(root, file), `import * as x from "${specifier}";\nexport { x };\n`);
    }

    writeFileSync(
      join(root, ".oxlintrc.json"),
      JSON.stringify({
        categories: { correctness: "off" },
        overrides: buildBoundaryOverrides(["island", "media"]),
      }),
    );

    flagged = restrictedFiles();
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each(VIOLATIONS)("barra %s importando %s", (file) => {
    expect(flagged).toContain(file);
  });

  it.each(ALLOWED)("permite %s importando %s", (file) => {
    expect(flagged).not.toContain(file);
  });

  it("gera um bloco por fatia e camada, mais o de shared", () => {
    expect(buildBoundaryOverrides(["island", "media", "timer"])).toHaveLength(13);
  });
});
