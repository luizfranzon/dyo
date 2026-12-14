import type { ActionId, Activity, ActivityId, SourceId } from "./activity";
import type { ActivityFeed } from "./activity-feed";
import type { ActivityPublisher, Unsubscribe } from "./activity-publisher";

type Listener = (activities: readonly Activity[]) => void;
type ActionHandler = (id: ActivityId, action: ActionId) => void;
type DismissHandler = (id: ActivityId) => void;

class HandlersBySource<Handler> {
  private readonly handlers = new Map<SourceId, Set<Handler>>();

  add(source: SourceId, handler: Handler): Unsubscribe {
    const set = this.handlers.get(source) ?? new Set<Handler>();
    set.add(handler);
    this.handlers.set(source, set);

    return () => {
      set.delete(handler);
    };
  }

  of(source: SourceId): Handler[] {
    return [...(this.handlers.get(source) ?? [])];
  }
}

export class InMemoryActivityChannel implements ActivityPublisher, ActivityFeed {
  private readonly activities = new Map<ActivityId, Activity>();
  private readonly listeners = new Set<Listener>();
  private readonly actionHandlers = new HandlersBySource<ActionHandler>();
  private readonly dismissHandlers = new HandlersBySource<DismissHandler>();

  start(activity: Activity): void {
    this.activities.delete(activity.id);
    this.activities.set(activity.id, activity);
    this.notify();
  }

  update(activity: Activity): void {
    if (!this.activities.has(activity.id)) return;

    this.activities.set(activity.id, activity);
    this.notify();
  }

  end(id: ActivityId): void {
    if (this.activities.delete(id)) this.notify();
  }

  onActionInvoked(source: SourceId, handler: ActionHandler): Unsubscribe {
    return this.actionHandlers.add(source, handler);
  }

  onDismissed(source: SourceId, handler: DismissHandler): Unsubscribe {
    return this.dismissHandlers.add(source, handler);
  }

  subscribe(listener: Listener): Unsubscribe {
    this.listeners.add(listener);
    listener(this.snapshot());

    return () => {
      this.listeners.delete(listener);
    };
  }

  invokeAction(id: ActivityId, action: ActionId): void {
    const activity = this.activities.get(id);
    if (!activity?.actions.some((descriptor) => descriptor.id === action)) return;

    for (const handler of this.actionHandlers.of(activity.source)) handler(id, action);
  }

  dismiss(id: ActivityId): void {
    const activity = this.activities.get(id);
    if (!activity?.dismissible) return;

    this.activities.delete(id);
    for (const handler of this.dismissHandlers.of(activity.source)) handler(id);
    this.notify();
  }

  private snapshot(): readonly Activity[] {
    return [...this.activities.values()];
  }

  private notify(): void {
    for (const listener of this.listeners) listener(this.snapshot());
  }
}
