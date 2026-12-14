import type { Activity } from "@shared/activity/activity";

export type ActivitySelectionPolicy = (activities: readonly Activity[]) => Activity | undefined;

export const byPriorityThenRecency: ActivitySelectionPolicy = (activities) =>
  activities.reduce<Activity | undefined>(
    (best, activity) => (!best || activity.priority >= best.priority ? activity : best),
    undefined,
  );
