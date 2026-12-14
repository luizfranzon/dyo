import type { Activity } from "@shared/activity/activity";

import type { ActivitySelectionPolicy } from "./selection-policy";

export interface ActivityQueue {
  readonly primary: Activity | null;
  readonly pending: readonly Activity[];
}

export const buildQueue = (
  activities: readonly Activity[],
  select: ActivitySelectionPolicy,
): ActivityQueue => {
  const primary = select(activities) ?? null;

  return { primary, pending: activities.filter((activity) => activity !== primary) };
};
