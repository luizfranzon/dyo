import type { Brand } from "@shared/kernel/brand";

export type DisplayId = Brand<string, "DisplayId">;

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Rect extends Size {
  readonly x: number;
  readonly y: number;
}

export interface Display {
  readonly id: DisplayId;
  readonly isPrimary: boolean;
  readonly bounds: Rect;
  readonly workArea: Rect;
  readonly scaleFactor: number;
}
