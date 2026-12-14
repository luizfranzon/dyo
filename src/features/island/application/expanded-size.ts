import type { Size } from "../domain/display";
import type { IslandTab } from "../domain/island-state";

export interface ExpandedSizeProvider {
  sizeFor(tab: IslandTab, customizing: boolean): Size;
  onSizeChanged(listener: () => void): () => void;
}
