import { describe, expect, it } from "vitest";

import { createLayout, resolveLayout } from "./layout";
import { DEFAULT_PLACEMENT, type Placement } from "./placement";
import { aDisplay, displayId } from "./testing/displays";

const on = (display: Placement["display"]): Placement => ({
  display,
  edge: "bottom",
  alignment: "end",
});

const primary = aDisplay("a");
const secondary = aDisplay("b", { isPrimary: false });

describe("createLayout", () => {
  it("aceita um Placement por Display", () => {
    expect(createLayout([on("primary"), on(displayId("b"))]).ok).toBe(true);
  });

  it("recusa dois Placements no mesmo Display", () => {
    expect(createLayout([on("primary"), on("primary")])).toEqual({
      ok: false,
      error: { type: "duplicateDisplay", display: "primary" },
    });
  });
});

describe("resolveLayout", () => {
  it("ativa os Placements com Display presente e deixa os demais Dormant", () => {
    const layout = [on(displayId("b")), on(displayId("gone"))];

    expect(resolveLayout(layout, [primary, secondary])).toEqual({
      active: [{ placement: layout[0], display: secondary }],
      dormant: [layout[1]],
    });
  });

  it("não põe duas Islands no mesmo Display", () => {
    const layout = [on("primary"), on(displayId("a"))];

    expect(resolveLayout(layout, [primary]).dormant).toEqual([layout[1]]);
  });

  it("assume o padrão no Display principal quando nada sobra", () => {
    expect(resolveLayout([on(displayId("gone"))], [secondary, primary]).active).toEqual([
      { placement: DEFAULT_PLACEMENT, display: primary },
    ]);
  });

  it("não ativa nada sem Displays", () => {
    expect(resolveLayout([on("primary")], []).active).toEqual([]);
  });
});
