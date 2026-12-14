import { describe, expect, it } from "vitest";

import type { Alignment, Edge } from "./edge";
import { coveringSize, islandBounds, orientedSize } from "./geometry";
import { aDisplay } from "./testing/displays";

const size = { width: 300, height: 40 };

const display = aDisplay("a", { workArea: { x: 1000, y: 50, width: 800, height: 600 } });

describe("islandBounds", () => {
  it.each<[Edge, Alignment, number, number, number, number]>([
    ["top", "start", 1000, 50, 300, 40],
    ["top", "center", 1250, 50, 300, 40],
    ["top", "end", 1500, 50, 300, 40],
    ["bottom", "start", 1000, 610, 300, 40],
    ["bottom", "center", 1250, 610, 300, 40],
    ["bottom", "end", 1500, 610, 300, 40],
    ["left", "start", 1000, 50, 40, 300],
    ["left", "center", 1000, 200, 40, 300],
    ["left", "end", 1000, 350, 40, 300],
    ["right", "start", 1760, 50, 40, 300],
    ["right", "center", 1760, 200, 40, 300],
    ["right", "end", 1760, 350, 40, 300],
  ])("borda %s, alinhamento %s", (edge, alignment, x, y, width, height) => {
    const placement = { display: "primary", edge, alignment } as const;

    expect(islandBounds(orientedSize(size, edge), placement, display)).toEqual({
      x,
      y,
      width,
      height,
    });
  });

  it("converte pixels lógicos em físicos pelo scaleFactor", () => {
    const placement = { display: "primary", edge: "top", alignment: "center" } as const;
    const scaled = aDisplay("a", { scaleFactor: 1.5 });

    expect(islandBounds({ width: 400, height: 150 }, placement, scaled)).toEqual({
      x: 660,
      y: 0,
      width: 600,
      height: 225,
    });
  });

  it("acha o menor tamanho que contém dois", () => {
    expect(coveringSize({ width: 10, height: 50 }, { width: 30, height: 20 })).toEqual({
      width: 30,
      height: 50,
    });
  });
});
