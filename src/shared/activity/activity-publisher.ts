import type { ActionId, Activity, ActivityId, SourceId } from "./activity";

export type Unsubscribe = () => void;

export interface ActivityPublisher {
  start(activity: Activity): void;
  update(activity: Activity): void;
  end(id: ActivityId): void;
  onActionInvoked(
    source: SourceId,
    handler: (id: ActivityId, action: ActionId) => void,
  ): Unsubscribe;
  onDismissed(source: SourceId, handler: (id: ActivityId) => void): Unsubscribe;
}
