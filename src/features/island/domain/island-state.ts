import type { Activity } from "@shared/activity/activity";

import { buildQueue } from "./activity-queue";
import type { ActivitySelectionPolicy } from "./selection-policy";

export type IslandMode = "idle" | "compact" | "expanded";

export const ISLAND_TABS = ["home", "mixer", "widgets", "notifications"] as const;

export type IslandTab = (typeof ISLAND_TABS)[number];

export const isCustomizable = (tab: IslandTab): boolean => tab === "home" || tab === "widgets";

export interface IslandState {
  readonly mode: IslandMode;
  readonly primary: Activity | null;
  readonly secondary: Activity | null;
  readonly featured: Activity | null;
  readonly activities: readonly Activity[];
  readonly tab: IslandTab;
  readonly customizing: boolean;
  readonly pointerInside: boolean;
  readonly reshaped: boolean;
}

export type IslandEvent =
  | { readonly type: "activitiesChanged"; readonly activities: readonly Activity[] }
  | { readonly type: "pointerEntered" }
  | { readonly type: "pointerLeft" }
  | { readonly type: "clicked" }
  | { readonly type: "hoverElapsed" }
  | { readonly type: "leaveElapsed" }
  | { readonly type: "visibilityRestored" }
  | { readonly type: "tabSelected"; readonly tab: IslandTab }
  | { readonly type: "customizeStarted" }
  | { readonly type: "customizeEnded" }
  | { readonly type: "featuredStepped"; readonly delta: 1 | -1 };

export type IslandEffect =
  | "startHover"
  | "cancelHover"
  | "startLeave"
  | "startSlowLeave"
  | "cancelLeave";

export interface Transition {
  readonly state: IslandState;
  readonly effects: readonly IslandEffect[];
}

export const INITIAL_STATE: IslandState = {
  mode: "idle",
  primary: null,
  secondary: null,
  featured: null,
  activities: [],
  tab: "home",
  customizing: false,
  pointerInside: false,
  reshaped: false,
};

const stay = (state: IslandState, ...effects: IslandEffect[]): Transition => ({ state, effects });

/** Whether the Compact is showing the large card. */
export const asksAttention = ({ mode, primary }: IslandState): boolean =>
  mode === "compact" && Boolean(primary?.content.report?.attention);

const pick = (activities: readonly Activity[], select: ActivitySelectionPolicy) => {
  const { primary, pending } = buildQueue(activities, select);

  return { primary, secondary: buildQueue(pending, select).primary };
};

const onActivitiesChanged = (
  state: IslandState,
  activities: readonly Activity[],
  select: ActivitySelectionPolicy,
): Transition => {
  const picked = pick(activities, select);

  if (state.mode !== "expanded") {
    const mode = picked.primary ? "compact" : "idle";
    const next: IslandState = { ...state, ...picked, mode, activities };

    // The large card has buttons: a hover already under way must not take it away.
    return asksAttention(next) ? stay(next, "cancelHover") : stay(next);
  }

  const featured =
    activities.find((activity) => activity.id === state.featured?.id) ?? picked.primary;

  return stay({ ...state, ...picked, featured, activities });
};

const expand = (state: IslandState, ...effects: IslandEffect[]): Transition =>
  state.mode === "expanded"
    ? stay(state)
    : stay({ ...state, mode: "expanded", featured: state.primary }, ...effects);

const collapse = (state: IslandState): Transition => {
  if (state.mode !== "expanded" || state.customizing) return stay(state);

  const mode = state.primary ? "compact" : "idle";

  return stay({ ...state, mode, featured: null, tab: "home", reshaped: false });
};

const onPointerLeft = (state: IslandState): Transition => {
  const next = { ...state, pointerInside: false };
  if (state.mode !== "expanded" || state.customizing) return stay(next, "cancelHover");

  return stay(next, "cancelHover", state.reshaped ? "startSlowLeave" : "startLeave");
};

const selectTab = (state: IslandState, tab: IslandTab): Transition => {
  if (state.mode !== "expanded" || state.tab === tab) return stay(state);

  const customizing = state.customizing && isCustomizable(tab);

  return stay({ ...state, tab, customizing, reshaped: true });
};

const startCustomizing = (state: IslandState): Transition => {
  const allowed = state.mode === "expanded" && isCustomizable(state.tab);

  return allowed ? stay({ ...state, customizing: true }, "cancelLeave") : stay(state);
};

const endCustomizing = (state: IslandState): Transition => {
  if (!state.customizing) return stay(state);

  const next = { ...state, customizing: false, reshaped: true };

  return state.pointerInside ? stay(next) : stay(next, "startSlowLeave");
};

const stepFeatured = (state: IslandState, delta: 1 | -1): Transition => {
  const { activities, featured } = state;
  if (state.mode !== "expanded" || activities.length < 2) return stay(state);

  const index = activities.findIndex((activity) => activity.id === featured?.id);
  const next = activities[(index + delta + activities.length) % activities.length];

  return stay({ ...state, featured: next ?? featured });
};

export const transition = (
  state: IslandState,
  event: IslandEvent,
  select: ActivitySelectionPolicy,
): Transition => {
  switch (event.type) {
    case "activitiesChanged":
      return onActivitiesChanged(state, event.activities, select);
    case "pointerEntered": {
      const next = { ...state, pointerInside: true, reshaped: false };
      if (asksAttention(state)) return stay(next);

      return stay(next, state.mode === "expanded" ? "cancelLeave" : "startHover");
    }
    case "pointerLeft":
      return onPointerLeft(state);
    case "clicked":
      return expand(state, "cancelHover");
    case "hoverElapsed":
      return expand(state);
    case "leaveElapsed":
      return collapse(state);
    case "visibilityRestored":
      return collapse({ ...state, pointerInside: false, reshaped: false });
    case "tabSelected":
      return selectTab(state, event.tab);
    case "customizeStarted":
      return startCustomizing(state);
    case "customizeEnded":
      return endCustomizing(state);
    case "featuredStepped":
      return stepFeatured(state, event.delta);
  }
};
