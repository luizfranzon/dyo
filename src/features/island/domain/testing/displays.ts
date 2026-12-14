import type { Display, DisplayId } from "../display";

export const displayId = (value: string): DisplayId => value as DisplayId;

export const aDisplay = (id: string, overrides: Partial<Display> = {}): Display => ({
  id: displayId(id),
  isPrimary: true,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 0, width: 1920, height: 1040 },
  scaleFactor: 1,
  ...overrides,
});
