import type { Unsubscribe } from "@shared/activity/activity-publisher";

import type { Rect } from "../domain/display";

interface Point {
  readonly x: number;
  readonly y: number;
}

export interface DesktopSnapshot {
  readonly windows: readonly {
    readonly monitor: Point;
    readonly bounds: Rect;
    readonly captioned: boolean;
    readonly maximized: boolean;
  }[];
  readonly exclusiveMonitor: Point | null;
  readonly pointer: Point | null;
  readonly pointerRestricted: boolean;
}

export interface DesktopGateway {
  subscribe(listener: (snapshot: DesktopSnapshot) => void): Unsubscribe;
}
