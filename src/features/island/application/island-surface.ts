import type { Rect } from "../domain/display";

export interface IslandSurface {
  show(): Promise<void>;
  hide(): Promise<void>;
  setIgnorePointer(ignore: boolean): Promise<void>;
  setBounds(rect: Rect, viewport: Rect): Promise<"clipped" | void>;
}
