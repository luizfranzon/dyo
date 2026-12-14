import type { ActionId, Activity, ActivityId, SourceId } from "../activity";

export const activityId = (value: string): ActivityId => value as ActivityId;
export const sourceId = (value: string): SourceId => value as SourceId;
export const actionId = (value: string): ActionId => value as ActionId;

export const anActivity = (id: string, overrides: Partial<Activity> = {}): Activity => ({
  id: activityId(id),
  source: sourceId("test"),
  priority: 10,
  dismissible: true,
  content: { title: id },
  actions: [],
  ...overrides,
});
