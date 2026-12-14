import type { Unsubscribe } from "@shared/activity/activity-publisher";

import type { Display } from "../domain/display";

export interface DisplayGateway {
  getDisplays(): Promise<readonly Display[]>;
  onDisplaysChanged(listener: () => void): Unsubscribe;
}
