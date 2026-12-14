import type { DisplayId } from "./display";
import type { Alignment, Edge } from "./edge";

export type DisplayRef = "primary" | DisplayId;

export interface Placement {
  readonly display: DisplayRef;
  readonly edge: Edge;
  readonly alignment: Alignment;
}

export const DEFAULT_PLACEMENT: Placement = {
  display: "primary",
  edge: "top",
  alignment: "center",
};
