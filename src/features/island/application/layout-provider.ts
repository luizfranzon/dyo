import type { Unsubscribe } from "@shared/activity/activity-publisher";

import type { Layout } from "../domain/layout";

export interface LayoutProvider {
  getLayout(): Layout;
  onLayoutChanged(listener: () => void): Unsubscribe;
}
