import type { ItemKind, Boards, BoardId, ItemSpec } from "../features/board/domain/board";
import type {
  BarSizes,
  IslandFrame,
  IslandTimings,
} from "../features/island/application/island-controller";
import type { Layout } from "../features/island/domain/layout";
import { DEFAULT_PLACEMENT } from "../features/island/domain/placement";

export const pauseTimeoutMs = 300_000;

export const timerDefaults = { defaultDurationMs: 5 * 60_000, doneVisibleMs: 60_000 };

export const barSizes: BarSizes = {
  idle: { width: 120, height: 28 },
  compact: { width: 360, height: 36 },
  attention: { width: 360, height: 132 },
};

export const agentTimings = { settledVisibleMs: 60_000 };

export const usageIntervals = { claudeEveryMs: 10_000, codexEveryMs: 5 * 60_000 };

export const islandFrame: IslandFrame = {
  flare: { idle: 12, compact: 16, expanded: 22 },
  shadow: 24,
};

export const expandedMetrics = {
  padding: 12,
  minWidth: 432,
  height: 190,
  customizingHeight: 254,
  emptyColumns: 4,
};

export const islandTimings: IslandTimings = {
  hoverDelayMs: 150,
  leaveDelayMs: 300,
  reshapeLeaveDelayMs: 1500,
  shrinkFallbackMs: 1000,
};

export const defaultLayout: Layout = [DEFAULT_PLACEMENT];

export const itemKinds = {
  activity: "activity" as ItemKind,
  clock: "clock" as ItemKind,
  timer: "timer" as ItemKind,
  agents: "agents" as ItemKind,
  claudeUsage: "claudeUsage" as ItemKind,
  codexUsage: "codexUsage" as ItemKind,
  aiUsage: "aiUsage" as ItemKind,
};

const widgets: readonly ItemSpec[] = [
  {
    kind: itemKinds.clock,
    label: "Relógio",
    icon: "schedule",
    tone: "violet",
    minColumns: 1,
    maxColumns: 2,
    defaultColumns: 2,
    removable: true,
  },
  {
    kind: itemKinds.timer,
    label: "Timer",
    icon: "timer",
    tone: "coral",
    minColumns: 2,
    maxColumns: 3,
    defaultColumns: 2,
    removable: true,
  },
  {
    kind: itemKinds.agents,
    label: "Agentes",
    icon: "smart_toy",
    tone: "violet",
    minColumns: 2,
    maxColumns: 3,
    defaultColumns: 3,
    removable: true,
  },
  {
    kind: itemKinds.claudeUsage,
    label: "Claude",
    icon: "claude",
    tone: "coral",
    minColumns: 2,
    maxColumns: 2,
    defaultColumns: 2,
    removable: true,
  },
  {
    kind: itemKinds.codexUsage,
    label: "Codex",
    icon: "codex",
    tone: "teal",
    minColumns: 2,
    maxColumns: 2,
    defaultColumns: 2,
    removable: true,
  },
  {
    kind: itemKinds.aiUsage,
    label: "Uso de IA",
    icon: "equalizer",
    tone: "violet",
    minColumns: 3,
    maxColumns: 3,
    defaultColumns: 3,
    removable: true,
  },
];

const activitySlot: ItemSpec = {
  kind: itemKinds.activity,
  label: "Activities",
  minColumns: 3,
  maxColumns: 6,
  defaultColumns: 4,
  removable: false,
};

export const boardCatalog: Readonly<Record<BoardId, readonly ItemSpec[]>> = {
  home: [activitySlot, ...widgets],
  widgets,
};

export const defaultBoards: Boards = {
  home: [{ kind: itemKinds.activity, columns: 4 }],
  widgets: [
    { kind: itemKinds.timer, columns: 2 },
    { kind: itemKinds.clock, columns: 2 },
  ],
};
