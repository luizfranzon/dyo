import type { Display, Rect, Size } from "./display";
import type { Alignment, Edge } from "./edge";
import type { Placement } from "./placement";

export const orientedSize = (size: Size, edge: Edge): Size =>
  edge === "left" || edge === "right" ? { width: size.height, height: size.width } : size;

export const coveringSize = (a: Size, b: Size): Size => ({
  width: Math.max(a.width, b.width),
  height: Math.max(a.height, b.height),
});

const align = (alignment: Alignment, start: number, available: number, length: number): number => {
  if (alignment === "start") return start;
  if (alignment === "end") return start + available - length;

  return start + Math.round((available - length) / 2);
};

export const islandBounds = (size: Size, placement: Placement, display: Display): Rect => {
  const width = Math.round(size.width * display.scaleFactor);
  const height = Math.round(size.height * display.scaleFactor);
  const area = display.workArea;
  const alongX = align(placement.alignment, area.x, area.width, width);
  const alongY = align(placement.alignment, area.y, area.height, height);

  switch (placement.edge) {
    case "top":
      return { x: alongX, y: area.y, width, height };
    case "bottom":
      return { x: alongX, y: area.y + area.height - height, width, height };
    case "left":
      return { x: area.x, y: alongY, width, height };
    case "right":
      return { x: area.x + area.width - width, y: alongY, width, height };
  }
};
