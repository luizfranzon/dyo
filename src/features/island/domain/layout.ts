import { err, ok, type Result } from "@shared/kernel/result";

import type { Display } from "./display";
import { DEFAULT_PLACEMENT, type DisplayRef, type Placement } from "./placement";

export type Layout = readonly Placement[];

export interface DuplicateDisplayError {
  readonly type: "duplicateDisplay";
  readonly display: DisplayRef;
}

export interface ActivePlacement {
  readonly placement: Placement;
  readonly display: Display;
}

export interface ResolvedLayout {
  readonly active: readonly ActivePlacement[];
  readonly dormant: readonly Placement[];
}

export const createLayout = (
  placements: readonly Placement[],
): Result<Layout, DuplicateDisplayError> => {
  const seen = new Set<DisplayRef>();

  for (const { display } of placements) {
    if (seen.has(display)) return err({ type: "duplicateDisplay", display });
    seen.add(display);
  }

  return ok(placements);
};

const findDisplay = (ref: DisplayRef, displays: readonly Display[]): Display | undefined =>
  displays.find((display) => (ref === "primary" ? display.isPrimary : display.id === ref));

export const resolveLayout = (layout: Layout, displays: readonly Display[]): ResolvedLayout => {
  const active: ActivePlacement[] = [];
  const dormant: Placement[] = [];
  const taken = new Set<Display>();

  for (const placement of layout) {
    const display = findDisplay(placement.display, displays);

    if (display && !taken.has(display)) {
      taken.add(display);
      active.push({ placement, display });
    } else {
      dormant.push(placement);
    }
  }

  if (active.length === 0) {
    const display = findDisplay("primary", displays);
    if (display) active.push({ placement: DEFAULT_PLACEMENT, display });
  }

  return { active, dormant };
};
