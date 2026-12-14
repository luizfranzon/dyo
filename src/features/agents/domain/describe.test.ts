import { describe, expect, it } from "vitest";

import { ago, describeTool, duration } from "./describe";

describe("describeTool", () => {
  it.each([
    [
      "Bash",
      { command: "pnpm test\necho" },
      "Executando comando",
      "pnpm test",
      "executar pnpm test",
    ],
    ["shell", {}, "Executando comando", "", "executar um comando"],
    ["Edit", { path: "C:\\a\\config.ts" }, "Editando arquivo", "config.ts", "editar config.ts"],
    ["Write", {}, "Editando arquivo", "", "editar um arquivo"],
    ["Read", { path: "/a/b.md" }, "Lendo arquivo", "b.md", "ler b.md"],
    ["Read", {}, "Lendo arquivo", "", "ler um arquivo"],
    ["Grep", {}, "Pesquisando no código", "", "pesquisar no código"],
    ["WebFetch", {}, "Pesquisando na web", "", "acessar a web"],
    ["mcp__x", { description: "Algo" }, "Usando mcp__x", "Algo", "usar mcp__x"],
  ])("descreve %s", (tool, input, doing, detail, ask) => {
    expect(describeTool(tool, input)).toEqual({ doing, detail, ask });
  });

  it("aceita uma ferramenta sem entrada", () => {
    expect(describeTool("Task").detail).toBe("");
  });
});

describe("tempos", () => {
  it("diz há quanto tempo aconteceu", () => {
    expect([ago(59_000), ago(120_000), ago(2 * 3_600_000)]).toEqual([
      "Agora",
      "Há 2 min",
      "Há 2 h",
    ]);
  });

  it("conta a duração nas duas maiores unidades", () => {
    expect([duration(-1), duration(42_000), duration(68_000), duration(3_900_000)]).toEqual([
      "0s",
      "42s",
      "1min 08s",
      "1h 05min",
    ]);
  });
});
