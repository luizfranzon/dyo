import { describe, expect, it } from "vitest";

import { fromReading, staleAge, STALE_AFTER_MS, untilReset, windowLabel } from "./usage";

describe("fromReading", () => {
  it("ordena as janelas da menor para a maior", () => {
    const usage = fromReading({
      readAt: 1,
      windows: [
        { minutes: 10_080, usedPercent: 2, resetsAt: 3 },
        { minutes: 300, usedPercent: 4, resetsAt: 5 },
      ],
    });

    expect(usage.status === "ready" && usage.windows.map((window) => window.minutes)).toEqual([
      300, 10_080,
    ]);
  });

  it("trata a falta de janelas como conta sem limite", () => {
    expect(fromReading({ readAt: 1, windows: [] })).toEqual({ status: "unlimited" });
  });
});

describe("textos", () => {
  it("nomeia a janela pela duração", () => {
    expect([windowLabel(300), windowLabel(10_080)]).toEqual(["5h", "7d"]);
  });

  it("mostra quanto falta para renovar", () => {
    expect([
      untilReset(-5),
      untilReset(48 * 60_000),
      untilReset(83 * 60_000),
      untilReset((3 * 24 + 6) * 3_600_000),
    ]).toEqual(["0min", "48min", "1h 23min", "3d 6h"]);
  });

  it("só mostra a idade de uma leitura velha", () => {
    expect([
      staleAge(0, STALE_AFTER_MS - 1),
      staleAge(0, STALE_AFTER_MS),
      staleAge(0, 3 * 3_600_000),
    ]).toEqual([null, "Há 30 min", "Há 3 h"]);
  });
});
