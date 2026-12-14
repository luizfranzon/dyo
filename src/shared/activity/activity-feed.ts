import type { ActionId, Activity, ActivityId } from "./activity";
import type { Unsubscribe } from "./activity-publisher";

export interface ActivityFeed {
  subscribe(listener: (activities: readonly Activity[]) => void): Unsubscribe;
  invokeAction(id: ActivityId, action: ActionId): void;
  dismiss(id: ActivityId): void;
}
